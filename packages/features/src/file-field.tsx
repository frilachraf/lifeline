"use client";

import { type Attachment, DISPLAYABLE_FILE_TYPES, fileProblem } from "@lifeline/shared";
import { Icon } from "@lifeline/ui";
import { useEffect, useId, useState } from "react";
import { previewPath } from "./media";
import { usePlatform } from "./platform";

/** A file that is waiting to be uploaded with the memory. */
export interface PendingFile {
  id: string;
  file: File;
  isUploaded: boolean;
}

export function toPending(files: Iterable<File>): { pending: PendingFile[]; problems: string[] } {
  const pending: PendingFile[] = [];
  const problems: string[] = [];
  for (const file of files) {
    const problem = fileProblem(file);
    if (problem) problems.push(problem);
    else pending.push({ id: crypto.randomUUID(), file, isUploaded: false });
  }
  return { pending, problems };
}

export function FileField({
  saved,
  pending,
  problems,
  onAdd,
  onRemoveSaved,
  onRemovePending,
}: {
  saved: Attachment[];
  pending: PendingFile[];
  problems: string[];
  onAdd: (files: File[]) => void;
  onRemoveSaved: (id: string) => void;
  onRemovePending: (id: string) => void;
}) {
  const id = useId();
  const { mediaUrl } = usePlatform();
  const savedUrl = (file: Attachment) => {
    const path = previewPath(file);
    return path && mediaUrl(path);
  };
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-bold">
        Photographs and videos (optional)
      </label>
      <div className="relative flex h-[49px] items-center justify-between rounded-control border border-rule bg-sheet px-[15px] text-[15px] text-ink-soft focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink hover:border-ink-soft">
        Choose or drop photographs
        <Icon name="clip" size={17} className="text-ink" />
        {/* Invisible but real, so clicking, the keyboard and dropping files all work. */}
        <input
          id={id}
          type="file"
          multiple
          accept={DISPLAYABLE_FILE_TYPES.join(",")}
          className="absolute inset-0 cursor-pointer opacity-0"
          onChange={({ target }) => {
            onAdd([...(target.files ?? [])]);
            target.value = "";
          }}
        />
      </div>
      {problems.map((problem) => (
        <p key={problem} role="alert" className="mt-1.5 text-sm text-alert">
          {problem}
        </p>
      ))}
      {saved.length + pending.length > 0 && (
        <ul className="mt-3 grid grid-cols-3 gap-3">
          {saved.map((file) => (
            <Thumbnail
              key={file.id}
              name={file.fileName}
              src={savedUrl(file)}
              onRemove={() => onRemoveSaved(file.id)}
            />
          ))}
          {pending.map(({ id, file }) => (
            <PendingThumbnail key={id} file={file} onRemove={() => onRemovePending(id)} />
          ))}
        </ul>
      )}
    </div>
  );
}

function PendingThumbnail({ file, onRemove }: { file: File; onRemove: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file.type.startsWith("image/")) return;
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  return <Thumbnail name={file.name} src={url} onRemove={onRemove} />;
}

function Thumbnail({
  name,
  src,
  onRemove,
}: {
  name: string;
  src: string | null;
  onRemove: () => void;
}) {
  return (
    <li className="relative aspect-square border border-rule bg-wash p-1">
      {src ? (
        // biome-ignore lint/performance/noImgElement: a local or private file, already small
        <img src={src} alt={name} className="size-full object-cover" />
      ) : (
        <span className="grid size-full content-center justify-items-center gap-1 overflow-hidden text-center text-xs break-all">
          <Icon name="photo" />
          {name}
        </span>
      )}
      <button
        type="button"
        aria-label={`Remove ${name}`}
        onClick={onRemove}
        className="absolute -top-2 -right-2 grid size-9 cursor-pointer place-items-center rounded-full border border-rule bg-sheet"
      >
        <Icon name="close" size={13} />
      </button>
    </li>
  );
}
