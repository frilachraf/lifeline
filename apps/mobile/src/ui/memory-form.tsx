import {
  checkDraft,
  cleanTags,
  DATE_PRECISIONS,
  type DraftErrors,
  formatLocalDate,
  guessType,
  type LocalDate,
  MEMORY_TYPES,
  type Memory,
  type MemoryType,
  memoryDates,
  PRECISION_LABELS,
  parseLocalDate,
  STICKER_NAMES,
  type StickerName,
  stickerOf,
  TYPE_LABELS,
  tagsIn,
  today,
} from "@lifeline/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, BackHandler, Pressable, View } from "react-native";
import { useArchive } from "../archive-context";
import { addPhoto, type ChosenFile } from "../photos";
import { Button, Choice, ErrorText, PickerField, Text, TextField } from "./controls";
import { pickDate } from "./date-picker";
import { Icon, Sticker } from "./marks";
import { PhotoField } from "./photo-field";
import { DetailScreen, goBack } from "./screen";
import { useColors } from "./theme";

const NONE = "none";
const NEW = "new";

/** Creates a memory, or edits the one it is given. */
export function MemoryForm({
  memory,
  date,
  onSaved,
}: {
  memory?: Memory;
  date?: LocalDate;
  onSaved: (id: string) => void;
}) {
  const { archive, memories, collections } = useArchive();
  const colors = useColors();
  const [title, setTitle] = useState(memory?.title ?? "");
  const [description, setDescription] = useState(memory?.description ?? "");
  const [startDate, setStartDate] = useState<LocalDate>(memory?.startDate ?? date ?? today());
  const [endDate, setEndDate] = useState<LocalDate | null>(memory?.endDate ?? null);
  const [precision, setPrecision] = useState(memory?.datePrecision ?? "day");
  const [chosenType, setChosenType] = useState<MemoryType | undefined>(memory?.type);
  const [collection, setCollection] = useState(memory?.categoryId ?? NONE);
  const [collectionName, setCollectionName] = useState("");
  const [tags, setTags] = useState(memory?.tags.join(", ") ?? "");
  const [isFavorite, setIsFavorite] = useState(memory?.isFavorite ?? false);
  const [sticker, setSticker] = useState<StickerName | undefined>(memory && stickerOf(memory));
  const [chosen, setChosen] = useState<ChosenFile[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [isOpen, setIsOpen] = useState(Boolean(memory));
  const [errors, setErrors] = useState<DraftErrors>({});
  const [error, setError] = useState<string>();
  const [status, setStatus] = useState<string>();
  // One id for the life of the form, so that pressing Save twice makes one memory.
  const [id] = useState(() => memory?.id ?? crypto.randomUUID());
  const [newCollectionId] = useState(() => crypto.randomUUID());
  const revision = useRef(memory?.revision);

  const saved = (memory?.attachments ?? []).filter((file) => !removed.includes(file.id));
  const type = chosenType ?? guessType(endDate !== null, chosen[0]?.type);
  const known = tagsIn(memories).filter(
    (tag) => !cleanTags(tags.split(",")).some((name) => name.toLowerCase() === tag.toLowerCase()),
  );

  const isDirty =
    title !== (memory?.title ?? "") ||
    description !== (memory?.description ?? "") ||
    chosen.length > 0 ||
    removed.length > 0;
  const leave = useLeave(isDirty && !status);

  async function save() {
    if (status) return;
    setError(undefined);
    const isNew = collection === NEW;
    const { input, errors: found } = checkDraft(
      {
        title,
        description,
        type,
        startDate,
        endDate,
        datePrecision: precision,
        categoryId: isNew ? newCollectionId : collection === NONE ? null : collection,
        isFavorite,
        sticker,
        metadata: memory?.metadata ?? {},
      },
      {
        fileCount: saved.length + chosen.length,
        newCollection: isNew ? collectionName : undefined,
      },
    );
    setErrors(found ?? {});
    if (!input) {
      if (Object.keys(found).some((field) => field !== "description")) setIsOpen(true);
      setError("Please check the highlighted fields.");
      return;
    }
    setStatus("Saving…");
    try {
      if (isNew) {
        await archive.memories.saveCollection({ id: newCollectionId, name: collectionName.trim() });
      }
      const names = cleanTags(tags.split(","));
      const result =
        revision.current === undefined
          ? await archive.memories.create(id, input, names)
          : await archive.memories.update(id, input, names, revision.current);
      revision.current = result.revision;
      const waiting = chosen.filter((file) => !file.isSaved);
      for (const [index, file] of waiting.entries()) {
        setStatus(`Adding ${index + 1} of ${waiting.length}…`);
        await addPhoto(archive, id, file);
        setChosen((all) =>
          all.map((item) => (item.id === file.id ? { ...item, isSaved: true } : item)),
        );
      }
      for (const file of memory?.attachments ?? []) {
        if (removed.includes(file.id)) await archive.memories.removeFile(file);
      }
      onSaved(id);
    } catch (problem) {
      console.warn(problem);
      setError(problem instanceof Error ? problem.message : "That could not be saved.");
      setStatus(undefined);
    }
  }

  const shownAs =
    precision === "day"
      ? undefined
      : `Shown as “${memoryDates({ type, startDate, endDate, datePrecision: precision })}”.`;

  return (
    <DetailScreen
      onClose={leave}
      title={memory ? "Edit memory" : "A new memory"}
      footer={
        <>
          <ErrorText>{error}</ErrorText>
          <Button
            isPrimary
            title={status ?? (memory ? "Save changes" : "Save memory")}
            disabled={Boolean(status)}
            onPress={save}
          />
        </>
      }
    >
      <PickerField
        label="Date"
        icon="calendar"
        value={formatLocalDate(startDate)}
        error={errors.startDate}
        onPress={() => pickDate(startDate, setStartDate)}
      />
      <TextField
        label="Title (optional)"
        value={title}
        onChangeText={setTitle}
        maxLength={200}
        error={errors.title}
      />
      <TextField
        label="Description"
        multiline
        value={description}
        onChangeText={setDescription}
        placeholder="What do you want to remember?"
        error={errors.description}
      />
      <PhotoField
        saved={saved}
        chosen={chosen.filter((file) => !file.isSaved)}
        onAdd={(files) => setChosen((all) => [...all, ...files])}
        onRemoveSaved={(fileId) => setRemoved((all) => [...all, fileId])}
        onRemoveChosen={(fileId) => setChosen((all) => all.filter((file) => file.id !== fileId))}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        onPress={() => setIsOpen(!isOpen)}
        style={{
          minHeight: 48,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          borderTopWidth: 1,
          borderColor: colors.rule,
        }}
      >
        <Icon name={isOpen ? "minus" : "plus"} size={18} />
        <Text kind="label">More details</Text>
      </Pressable>
      {isOpen && (
        <>
          <Choice
            label="Kind of memory"
            options={MEMORY_TYPES.map((value) => ({ value, label: TYPE_LABELS[value] }))}
            value={type}
            onChange={setChosenType}
          />
          <PickerField
            label="Until (optional)"
            icon="calendar"
            value={endDate ? formatLocalDate(endDate) : "No end date"}
            error={errors.endDate}
            hint={
              type === "period" && !endDate ? "Leave empty if it is still going on." : undefined
            }
            onPress={() => pickDate(endDate ?? startDate, setEndDate)}
          />
          {endDate && <Button title="Remove the end date" onPress={() => setEndDate(null)} />}
          <Choice
            label="How exact is the date?"
            options={DATE_PRECISIONS.map((value) => ({ value, label: PRECISION_LABELS[value] }))}
            value={precision}
            onChange={setPrecision}
            hint={shownAs}
          />
          <Choice
            label="Collection (optional)"
            options={[
              { value: NONE, label: "None" },
              ...collections.map(({ id: value, name }) => ({ value, label: name })),
              { value: NEW, label: "New…" },
            ]}
            value={collection}
            onChange={setCollection}
          />
          {collection === NEW && (
            <TextField
              label="Name of the new collection"
              value={collectionName}
              onChangeText={setCollectionName}
              maxLength={60}
              error={errors.collection}
            />
          )}
          <TextField
            label="Tags (optional)"
            value={tags}
            onChangeText={setTags}
            autoCapitalize="none"
            hint="Put commas between them."
          />
          {known.length > 0 && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: -8 }}>
              {known.slice(0, 12).map((tag) => (
                <Button
                  key={tag}
                  title={tag}
                  icon="plus"
                  accessibilityLabel={`Add tag ${tag}`}
                  onPress={() => setTags(cleanTags([...tags.split(","), tag]).join(", "))}
                />
              ))}
            </View>
          )}
          <Choice<StickerName | typeof NONE>
            label="Sticker (optional)"
            options={[
              { value: NONE, label: "None" },
              ...STICKER_NAMES.map((name) => ({
                value: name,
                label: name,
                content: <Sticker name={name} size={28} />,
              })),
            ]}
            value={sticker ?? NONE}
            onChange={(value) => setSticker(value === NONE ? undefined : value)}
            error={errors.sticker}
          />
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel="Favourite"
            accessibilityState={{ checked: isFavorite }}
            onPress={() => setIsFavorite(!isFavorite)}
            style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12 }}
          >
            <Icon name="heart" isFilled={isFavorite} size={24} />
            <Text>{isFavorite ? "A favourite" : "Make it a favourite"}</Text>
          </Pressable>
        </>
      )}
    </DetailScreen>
  );
}

/** Returns how to leave the form, which asks first when something was typed. */
export function useLeave(isDirty: boolean): () => void {
  const leave = useCallback(() => {
    if (!isDirty) return goBack();
    Alert.alert("Leave without saving?", "What you typed will be lost.", [
      { text: "Keep writing", style: "cancel" },
      { text: "Leave", style: "destructive", onPress: goBack },
    ]);
  }, [isDirty]);
  useEffect(() => {
    if (!isDirty) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      leave();
      return true;
    });
    return () => subscription.remove();
  }, [isDirty, leave]);
  return leave;
}

export const readDateParam = (value: string | undefined): LocalDate | undefined => {
  try {
    return value ? parseLocalDate(value) : undefined;
  } catch {
    return undefined;
  }
};
