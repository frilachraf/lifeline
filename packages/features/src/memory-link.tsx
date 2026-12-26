"use client";

import { type Memory, memoryDates } from "@lifeline/shared";
import { PhotoCard } from "./memory-photo";
import { usePlatform } from "./platform";

/** A dated card that opens the memory. */
export function MemoryLink({ memory }: { memory: Memory }) {
  const { Link } = usePlatform();
  return (
    <Link href={`/memories/${memory.id}`} className="group block">
      <span className="block font-hand text-[22px] leading-tight">{memoryDates(memory)}</span>
      <PhotoCard memory={memory} className="mt-4 transition-transform group-hover:rotate-0" />
    </Link>
  );
}

export function MemoryGrid({ memories }: { memories: Memory[] }) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,190px),1fr))] gap-x-7 gap-y-9">
      {memories.map((memory) => (
        <li key={memory.id}>
          <MemoryLink memory={memory} />
        </li>
      ))}
    </ul>
  );
}
