import type { Memory } from "@lifeline/shared";
import Image from "next/image";
import { coverUrl } from "@/lib/media";

/** The picture for a memory's card, or undefined when it has none. */
export function memoryPhoto(memory: Memory) {
  const src = coverUrl(memory);
  if (!src) return undefined;
  return (
    <span className="relative block size-full bg-wash">
      {/* Already small, and private, so Next's image server is not involved. */}
      <Image src={src} alt="" fill unoptimized draggable={false} className="object-cover" />
      {memory.attachments.length > 1 && (
        <span className="absolute right-1.5 bottom-1.5 rounded-full bg-sheet px-2 py-0.5 text-xs font-bold">
          <span className="sr-only">Files: </span>
          {memory.attachments.length}
        </span>
      )}
    </span>
  );
}
