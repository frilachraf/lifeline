import { type Memory, memoryTitle } from "@lifeline/shared";
import type { ReactNode } from "react";
import { Icon, STICKER_NAMES, Sticker, type StickerName } from "./marks";
import { PaperNote, TapedPhoto } from "./paper";

const TILTS = ["-rotate-2", "rotate-1", "-rotate-1", "rotate-2"];

/** Cards sit slightly crooked. The angle comes from the id, so it never changes. */
function tiltOf(id: string): string {
  let sum = 0;
  for (const character of id) sum += character.charCodeAt(0);
  return TILTS[sum % TILTS.length] ?? "";
}

export function stickerOf(memory: Memory): StickerName | undefined {
  const chosen = STICKER_NAMES.find((name) => name === memory.metadata.sticker);
  return chosen ?? (memory.type === "milestone" ? "star" : undefined);
}

/**
 * One memory as a taped photograph or a paper note. It is not a link itself, so
 * each app can wrap it in its own router's link.
 */
export function MemoryCard({
  memory,
  photo,
  className = "",
  isCompact = false,
}: {
  memory: Memory;
  /** The image, for photo and video memories. A blank print is shown without one. */
  photo?: ReactNode;
  className?: string;
  /** Limits the text to a few lines, for places with a fixed height. */
  isCompact?: boolean;
}) {
  const title = memoryTitle(memory);
  const isPhoto = Boolean(photo) || memory.type === "photo" || memory.type === "video";
  return (
    <div className={`relative ${tiltOf(memory.id)} ${className}`}>
      {memory.type === "sticker" && !isPhoto ? (
        <div className="flex flex-col items-center gap-1 py-2 text-center font-hand">
          <Sticker name={stickerOf(memory) ?? "spark"} size={72} />
          <span
            className={
              memory.title
                ? `text-xl leading-tight break-words ${isCompact ? "line-clamp-2" : ""}`
                : "sr-only"
            }
          >
            {title}
          </span>
        </div>
      ) : isPhoto ? (
        <TapedPhoto caption={isCompact ? <span className="line-clamp-1">{title}</span> : title}>
          {photo ?? <BlankPrint />}
        </TapedPhoto>
      ) : (
        <PaperNote
          title={isCompact ? <span className="line-clamp-2">{title}</span> : title}
          sticker={stickerOf(memory)}
        >
          {memory.title && memory.description && (
            <span className={isCompact ? "line-clamp-2" : "line-clamp-4"}>
              {memory.description}
            </span>
          )}
        </PaperNote>
      )}
      {memory.isFavorite && (
        <span className="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-sheet">
          <Icon name="heart" size={17} />
          <span className="sr-only">Favourite</span>
        </span>
      )}
    </div>
  );
}

function BlankPrint() {
  return (
    <span className="grid size-full place-items-center bg-wash text-ink-soft">
      <Icon name="photo" size={28} />
    </span>
  );
}
