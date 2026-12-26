"use client";

import {
  type Attachment,
  type Collection,
  isVideo,
  type Memory,
  stickerOf,
} from "@lifeline/shared";
import { Icon, Sticker } from "@lifeline/ui";
import { previewPath } from "./media";
import { usePlatform } from "./platform";

/** Everything about a memory below its title and date. */
export function MemoryDetails({ memory, collection }: { memory: Memory; collection?: Collection }) {
  const { Link, mediaUrl, openFile } = usePlatform();
  const sticker = stickerOf(memory);
  const previewUrl = (file: Attachment) => {
    const path = previewPath(file);
    return path ? mediaUrl(path) : undefined;
  };
  return (
    <>
      {sticker && <Sticker name={sticker} size={48} className="mt-6" />}
      {memory.attachments.length > 0 && (
        <ul className="mt-8 space-y-6">
          {memory.attachments.map((file, index) => (
            <li
              key={file.id}
              className={`relative rounded-photo border border-rule bg-sheet p-2 shadow-paper ${isVideo(file) ? "" : index % 2 ? "rotate-1" : "-rotate-1"}`}
            >
              {isVideo(file) ? (
                // biome-ignore lint/a11y/useMediaCaption: a person's own video has no captions
                <video
                  controls
                  preload="metadata"
                  poster={previewUrl(file)}
                  src={mediaUrl(file.path)}
                  aria-label={file.fileName}
                  className="w-full"
                />
              ) : (
                <a
                  href={mediaUrl(file.path)}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(event) => {
                    if (!openFile) return;
                    event.preventDefault();
                    openFile(file.path);
                  }}
                >
                  {/* biome-ignore lint/performance/noImgElement: private, already small, and its shape is not known */}
                  <img
                    src={previewUrl(file)}
                    alt={`Open ${file.fileName} at full size`}
                    className="w-full"
                  />
                </a>
              )}
              <span
                aria-hidden="true"
                className="absolute -top-2.5 left-1/2 h-[17px] w-[60px] -translate-x-1/2 -rotate-7 bg-tape/80"
              />
            </li>
          ))}
        </ul>
      )}
      {memory.description && (
        <p className="mt-7 leading-relaxed break-words whitespace-pre-wrap">{memory.description}</p>
      )}
      {(collection || memory.tags.length > 0) && (
        <div className="mt-8 border-t border-rule pt-4 text-sm">
          {collection && (
            <Link
              href={`/memories?collection=${collection.id}`}
              className="flex min-h-11 items-center gap-2.5 hover:underline"
            >
              <Icon name="folder" size={18} />
              {collection.name}
            </Link>
          )}
          {memory.tags.length > 0 && (
            <ul aria-label="Tags" className="mt-1 flex flex-wrap gap-2">
              {memory.tags.map((tag) => (
                <li key={tag} className="max-w-full">
                  <Link
                    href={`/memories?tag=${encodeURIComponent(tag)}`}
                    className="flex min-h-9 items-center rounded-control border border-rule bg-wash px-3 break-all hover:border-ink-soft"
                  >
                    {tag}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}
