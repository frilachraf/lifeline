import { z } from "zod";
import {
  collectionNameSchema,
  type MemoryInput,
  type MemoryType,
  memoryInputSchema,
} from "./memory";
import { STICKER_NAMES, type StickerName } from "./stickers";

/** A memory as it is typed in a form, on any platform. */
export interface MemoryDraft {
  title: string;
  description: string;
  type: MemoryType;
  startDate: string;
  endDate: string | null;
  datePrecision: "day" | "month" | "year";
  categoryId: string | null;
  isFavorite: boolean;
  sticker: StickerName | undefined;
  /** What the memory had before, for a memory that is edited. */
  metadata: Record<string, unknown>;
}

export type DraftErrors = Record<string, string | undefined>;

/** What can be saved, or what is wrong with each field. */
export function checkDraft(
  { sticker, ...draft }: MemoryDraft,
  options: { fileCount: number; newCollection?: string },
): { input: MemoryInput; errors: null } | { input: null; errors: DraftErrors } {
  const { sticker: _, ...metadata } = draft.metadata;
  const input = memoryInputSchema.safeParse({
    ...draft,
    metadata: sticker ? { ...metadata, sticker } : metadata,
  });
  const errors: DraftErrors = {};
  if (!input.success) {
    for (const [field, messages] of Object.entries(z.flattenError(input.error).fieldErrors)) {
      errors[field] = messages?.[0];
    }
  }
  if (draft.type === "sticker") {
    if (!sticker) errors.sticker = "Choose a sticker.";
  } else if (!draft.title.trim() && !draft.description.trim() && options.fileCount === 0) {
    errors.description = "Write a few words about this memory.";
  }
  if (options.newCollection !== undefined) {
    const name = collectionNameSchema.safeParse(options.newCollection);
    if (!name.success) errors.collection = name.error.issues[0]?.message;
  }
  if (!input.success || Object.values(errors).some(Boolean)) return { input: null, errors };
  return { input: input.data, errors: null };
}

/** The kind of memory, when the person did not choose one. */
export function guessType(hasEnd: boolean, firstFileType: string | undefined): MemoryType {
  if (firstFileType) return firstFileType.startsWith("video/") ? "video" : "photo";
  return hasEnd ? "period" : "event";
}

export function stickerOf(memory: {
  type: MemoryType;
  metadata: Record<string, unknown>;
}): StickerName | undefined {
  const chosen = STICKER_NAMES.find((name) => name === memory.metadata.sticker);
  return chosen ?? (memory.type === "milestone" ? "star" : undefined);
}
