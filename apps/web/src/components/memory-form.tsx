"use client";

import {
  type Collection,
  collectionNameSchema,
  DATE_PRECISIONS,
  isLocalDate,
  isVideo,
  MEMORY_TYPES,
  type Memory,
  type MemoryType,
  memoryDates,
  memoryInputSchema,
  today,
} from "@lifeline/shared";
import {
  Button,
  Icon,
  SelectField,
  STICKER_NAMES,
  Sticker,
  type StickerName,
  stickerOf,
  TextArea,
  TextField,
} from "@lifeline/ui";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { browserRepository } from "@/lib/browser-repository";
import { saveProblem } from "@/lib/errors";
import { TYPE_LABELS } from "@/lib/labels";
import { makePreview } from "@/lib/preview";
import { FileField, type PendingFile, toPending } from "./file-field";
import { FormError } from "./form-parts";
import { TagField } from "./tag-field";

const PRECISION_LABELS = { day: "Exact days", month: "Only the month", year: "Only the year" };
const NEW_COLLECTION = "new";

export interface MemoryDefaults {
  date?: string;
  endDate?: string;
  type?: MemoryType;
  files?: File[];
}

/** Creates a memory, or edits the one it is given. */
export function MemoryForm({
  memory,
  defaults = {},
  collections,
  knownTags,
  onSaved,
}: {
  memory?: Memory;
  defaults?: MemoryDefaults;
  collections: Collection[];
  knownTags: string[];
  onSaved: (memory: Memory) => void;
}) {
  const [title, setTitle] = useState(memory?.title ?? "");
  const [description, setDescription] = useState(memory?.description ?? "");
  const [startDate, setStartDate] = useState<string>(memory?.startDate ?? defaults.date ?? "");
  const [endDate, setEndDate] = useState<string>(memory?.endDate ?? defaults.endDate ?? "");
  const [precision, setPrecision] = useState(memory?.datePrecision ?? "day");
  const [chosenType, setChosenType] = useState(memory?.type ?? defaults.type);
  const [collectionId, setCollectionId] = useState(memory?.categoryId ?? "");
  const [collectionName, setCollectionName] = useState("");
  const [tags, setTags] = useState(memory?.tags ?? []);
  const [isFavorite, setIsFavorite] = useState(memory?.isFavorite ?? false);
  const [sticker, setSticker] = useState<StickerName | undefined>(memory && stickerOf(memory));
  const [initialFiles] = useState(() => toPending(defaults.files ?? []));
  const [pending, setPending] = useState<PendingFile[]>(initialFiles.pending);
  const [fileProblems, setFileProblems] = useState(initialFiles.problems);
  const [removed, setRemoved] = useState<string[]>([]);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});
  const [error, setError] = useState<string>();
  const [status, setStatus] = useState<string>();
  const [isDirty, setIsDirty] = useState(false);

  // One id for the life of the form: pressing Save again after a lost
  // connection finishes the same memory instead of making another.
  const [id] = useState(() => memory?.id ?? crypto.randomUUID());
  const [newCollectionId] = useState(() => crypto.randomUUID());
  const revision = useRef(memory?.revision);

  // The server may already be on another day, so today comes from the browser.
  useEffect(() => {
    setStartDate((date) => date || today());
  }, []);

  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [isDirty]);

  const saved = (memory?.attachments ?? []).filter((file) => !removed.includes(file.id));
  const type = chosenType ?? guessType(endDate, pending);

  function addFiles(files: File[]) {
    const added = toPending(files);
    setPending((current) => [...current, ...added.pending]);
    setFileProblems(added.problems);
    setIsDirty(true);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (status) return;
    setError(undefined);

    const { sticker: _, ...metadata } = memory?.metadata ?? {};
    const input = memoryInputSchema.safeParse({
      title,
      description,
      type,
      startDate,
      endDate: endDate || null,
      datePrecision: precision,
      categoryId: collectionId === NEW_COLLECTION ? newCollectionId : collectionId || null,
      isFavorite,
      metadata: sticker ? { ...metadata, sticker } : metadata,
    });
    const errors: typeof fieldErrors = {};
    if (!input.success) {
      for (const [field, messages] of Object.entries(z.flattenError(input.error).fieldErrors)) {
        errors[field] = messages?.[0];
      }
    }
    if (type === "sticker") {
      if (!sticker) errors.sticker = "Choose a sticker.";
    } else if (!title.trim() && !description.trim() && saved.length + pending.length === 0) {
      errors.description = "Write a few words about this memory.";
    }
    const newCollection = collectionNameSchema.safeParse(collectionName);
    if (collectionId === NEW_COLLECTION && !newCollection.success) {
      errors.collection = newCollection.error.issues[0]?.message;
    }
    setFieldErrors(errors);
    if (!input.success || Object.values(errors).some(Boolean)) {
      setError("Please check the highlighted fields.");
      return;
    }

    const repository = browserRepository();
    try {
      setStatus("Saving…");
      if (collectionId === NEW_COLLECTION && newCollection.success) {
        try {
          await repository.saveCollection({ id: newCollectionId, name: newCollection.data });
        } catch (problem) {
          setFieldErrors({ collection: (problem as Error).message });
          setError("Please check the highlighted fields.");
          return;
        }
      }
      const result =
        memory && revision.current !== undefined
          ? await repository.update(id, input.data, tags, revision.current)
          : await repository.create(id, input.data, tags);
      revision.current = result.revision;

      const failed = await upload();
      if (failed.length > 0) {
        setError(`Your words are saved, but these files are not: ${failed.join(", ")}. Try again.`);
        return;
      }
      for (const file of memory?.attachments ?? []) {
        if (removed.includes(file.id)) await repository.removeFile(file);
      }
      setIsDirty(false);
      onSaved((await repository.get(id)) ?? result);
    } catch (problem) {
      setError(saveProblem(problem));
    } finally {
      setStatus(undefined);
    }
  }

  /** Uploads what has not been sent yet and returns the names that failed. */
  async function upload(): Promise<string[]> {
    const failed: string[] = [];
    const waiting = pending.filter((item) => !item.isUploaded);
    for (const [index, { id: fileId, file }] of waiting.entries()) {
      setStatus(`Uploading ${index + 1} of ${waiting.length}…`);
      try {
        const preview = await makePreview(file);
        await browserRepository().addFile(id, {
          id: fileId,
          name: file.name,
          data: file,
          preview,
        });
        setPending((current) =>
          current.map((item) => (item.id === fileId ? { ...item, isUploaded: true } : item)),
        );
      } catch (problem) {
        console.error(problem);
        failed.push(file.name);
      }
    }
    return failed;
  }

  return (
    <form onSubmit={save} onChange={() => setIsDirty(true)} noValidate className="space-y-5">
      <TextField
        label={endDate || type === "period" ? "From" : "Date"}
        type="date"
        value={startDate}
        onChange={({ target }) => setStartDate(target.value)}
        error={fieldErrors.startDate}
      />
      <TextField
        label="Title (optional)"
        placeholder="Give it a little name"
        value={title}
        onChange={({ target }) => setTitle(target.value)}
        error={fieldErrors.title}
      />
      <TextArea
        label="Description"
        placeholder="A quiet afternoon worth remembering…"
        value={description}
        onChange={({ target }) => setDescription(target.value)}
        error={fieldErrors.description}
      />
      <FileField
        saved={saved}
        pending={pending}
        problems={fileProblems}
        onAdd={addFiles}
        onRemoveSaved={(fileId) => {
          setRemoved((current) => [...current, fileId]);
          setIsDirty(true);
        }}
        onRemovePending={(fileId) =>
          setPending((current) => current.filter((item) => item.id !== fileId))
        }
      />
      <details
        open={Boolean(memory || defaults.type || defaults.endDate) || undefined}
        className="group border-y border-rule"
      >
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 text-sm font-bold">
          <span className="group-open:hidden">
            <Icon name="plus" size={17} />
          </span>
          <span className="hidden group-open:block">
            <Icon name="minus" size={17} />
          </span>
          More details
        </summary>
        <div className="space-y-5 pt-2 pb-6">
          <SelectField
            label="Kind of memory"
            value={type}
            onChange={({ target }) => setChosenType(target.value as MemoryType)}
          >
            {MEMORY_TYPES.map((value) => (
              <option key={value} value={value}>
                {TYPE_LABELS[value]}
              </option>
            ))}
          </SelectField>
          <TextField
            label="Until (optional)"
            type="date"
            value={endDate}
            onChange={({ target }) => setEndDate(target.value)}
            error={fieldErrors.endDate}
            hint={
              type === "period" && !endDate ? "Leave empty if it is still going on." : undefined
            }
          />
          <SelectField
            label="How exact is the date?"
            value={precision}
            onChange={({ target }) => setPrecision(target.value as typeof precision)}
            hint={shownAs(type, startDate, endDate, precision)}
          >
            {DATE_PRECISIONS.map((value) => (
              <option key={value} value={value}>
                {PRECISION_LABELS[value]}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Collection (optional)"
            value={collectionId}
            onChange={({ target }) => setCollectionId(target.value)}
          >
            <option value="">None</option>
            {collections.map((collection) => (
              <option key={collection.id} value={collection.id}>
                {collection.name}
              </option>
            ))}
            <option value={NEW_COLLECTION}>New collection…</option>
          </SelectField>
          {collectionId === NEW_COLLECTION && (
            <TextField
              label="Name of the new collection"
              value={collectionName}
              onChange={({ target }) => setCollectionName(target.value)}
              error={fieldErrors.collection}
            />
          )}
          <TagField
            tags={tags}
            suggestions={knownTags}
            onChange={(next) => {
              setTags(next);
              setIsDirty(true);
            }}
          />
          <StickerPicker value={sticker} onChange={setSticker} error={fieldErrors.sticker} />
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
            <input
              type="checkbox"
              checked={isFavorite}
              onChange={({ target }) => setIsFavorite(target.checked)}
              className="size-5 accent-ink"
            />
            Favourite
          </label>
        </div>
      </details>
      <FormError>{error}</FormError>
      <Button type="submit" disabled={Boolean(status)} className="w-full">
        {status ?? (memory ? "Save changes" : "Save memory")}
      </Button>
    </form>
  );
}

function guessType(endDate: string, files: PendingFile[]): MemoryType {
  const first = files[0];
  if (first) return isVideo({ fileType: first.file.type }) ? "video" : "photo";
  return endDate ? "period" : "event";
}

/** Shows how an approximate date will read, since the boxes always ask for a day. */
function shownAs(
  type: MemoryType,
  start: string,
  end: string,
  datePrecision: Memory["datePrecision"],
) {
  if (datePrecision === "day" || !isLocalDate(start)) return undefined;
  const endDate = isLocalDate(end) && end >= start ? end : null;
  return `Any day in it will do. Shown as “${memoryDates({ type, startDate: start, endDate, datePrecision })}”.`;
}

function StickerPicker({
  value,
  onChange,
  error,
}: {
  value: StickerName | undefined;
  onChange: (sticker: StickerName | undefined) => void;
  error?: string;
}) {
  const option =
    "grid h-12 min-w-12 cursor-pointer place-items-center rounded-control border border-rule bg-sheet px-2 text-sm has-checked:border-ink has-checked:bg-wash has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink";
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-bold">Sticker (optional)</legend>
      <div className="flex flex-wrap gap-2">
        <label className={option}>
          <input
            type="radio"
            name="sticker"
            checked={!value}
            onChange={() => onChange(undefined)}
            className="sr-only"
          />
          None
        </label>
        {STICKER_NAMES.map((name) => (
          <label key={name} className={option}>
            <input
              type="radio"
              name="sticker"
              checked={value === name}
              onChange={() => onChange(name)}
              className="sr-only"
            />
            <Sticker name={name} size={28} />
            <span className="sr-only">{name}</span>
          </label>
        ))}
      </div>
      {error && <p className="mt-1.5 text-sm text-alert">{error}</p>}
    </fieldset>
  );
}
