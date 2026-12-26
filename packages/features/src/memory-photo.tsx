"use client";

import type { Memory } from "@lifeline/shared";
import { MemoryCard } from "@lifeline/ui";
import { useCoverUrl } from "./media";

/** A memory's card with its picture. */
export function PhotoCard({
  memory,
  className,
  isCompact,
}: {
  memory: Memory;
  className?: string;
  isCompact?: boolean;
}) {
  const src = useCoverUrl(memory);
  return (
    <MemoryCard
      memory={memory}
      className={className}
      isCompact={isCompact}
      photo={
        src && (
          <span className="relative block size-full bg-wash">
            {/* biome-ignore lint/performance/noImgElement: private and already small */}
            <img
              src={src}
              alt=""
              loading="lazy"
              draggable={false}
              className="size-full object-cover"
            />
            {memory.attachments.length > 1 && (
              <span className="absolute right-1.5 bottom-1.5 rounded-full bg-sheet px-2 py-0.5 text-xs font-bold">
                <span className="sr-only">Files: </span>
                {memory.attachments.length}
              </span>
            )}
          </span>
        )
      }
    />
  );
}
