import type { Memory, MemoryType } from "./memory";
import { memoryDates } from "./memory-view";

export interface MemoryFilter {
  text?: string;
  collectionId?: string;
  tag?: string;
  type?: MemoryType;
  favoritesOnly?: boolean;
}

/** Lower case and without accents, so "ete" finds "Été". */
function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function isFiltering(filter: MemoryFilter): boolean {
  return Boolean(
    filter.text?.trim() || filter.collectionId || filter.tag || filter.type || filter.favoritesOnly,
  );
}

/** Every word must appear somewhere in the title, description, tags or date. */
export function filterMemories(memories: Memory[], filter: MemoryFilter): Memory[] {
  if (!isFiltering(filter)) return memories;
  const words = fold(filter.text ?? "")
    .split(/\s+/)
    .filter(Boolean);
  const tag = filter.tag && fold(filter.tag);
  return memories.filter((memory) => {
    if (filter.collectionId && memory.categoryId !== filter.collectionId) return false;
    if (filter.type && memory.type !== filter.type) return false;
    if (filter.favoritesOnly && !memory.isFavorite) return false;
    if (tag && !memory.tags.some((name) => fold(name) === tag)) return false;
    if (words.length === 0) return true;
    const text = fold(
      [memory.title, memory.description, ...memory.tags, memoryDates(memory)].join(" "),
    );
    return words.every((word) => text.includes(word));
  });
}

/** Every tag in use, in alphabetical order. */
export function tagsIn(memories: Memory[]): string[] {
  const names = new Set(memories.flatMap((memory) => memory.tags));
  return [...names].sort((a, b) => a.localeCompare(b));
}
