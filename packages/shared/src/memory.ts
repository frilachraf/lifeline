import { z } from "zod";
import { type LocalDate, localDateSchema } from "./local-date";

// Keep these in step with the enums in supabase/migrations. The mappers in
// packages/database stop compiling when the two drift apart.
export const MEMORY_TYPES = [
  "event",
  "period",
  "note",
  "photo",
  "video",
  "sticker",
  "milestone",
] as const;
export type MemoryType = (typeof MEMORY_TYPES)[number];

export const DATE_PRECISIONS = ["day", "month", "year"] as const;

export interface Memory {
  id: string;
  title: string;
  description: string;
  type: MemoryType;
  startDate: LocalDate;
  /** Null for a single day, or for a period that is still going on. */
  endDate: LocalDate | null;
  datePrecision: (typeof DATE_PRECISIONS)[number];
  categoryId: string | null;
  isFavorite: boolean;
  /** Position, rotation and other layout details. */
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export const memoryInputSchema = z
  .object({
    title: z.string().trim().max(200, "Keep the title under 200 characters.").default(""),
    description: z.string().trim().max(50_000, "This description is too long to save.").default(""),
    type: z.enum(MEMORY_TYPES).default("event"),
    startDate: localDateSchema,
    endDate: localDateSchema.nullable().default(null),
    datePrecision: z.enum(DATE_PRECISIONS).default("day"),
    categoryId: z.uuid().nullable().default(null),
    isFavorite: z.boolean().default(false),
    metadata: z.record(z.string(), z.unknown()).default({}),
  })
  .refine((memory) => memory.endDate === null || memory.endDate >= memory.startDate, {
    path: ["endDate"],
    error: "The end date must be on or after the start date.",
  });
export type MemoryInput = z.infer<typeof memoryInputSchema>;

/** The short form behind the "+" button and the Android widget. */
export const quickMemorySchema = z.object({
  date: localDateSchema,
  title: z.string().trim().max(200, "Keep the title under 200 characters.").default(""),
  description: z
    .string()
    .trim()
    .min(1, "Write a few words about this memory.")
    .max(50_000, "This description is too long to save."),
});
