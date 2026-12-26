import {
  firstDayOf,
  isLocalDate,
  type LocalDate,
  MEMORY_TYPES,
  today,
  type YearMonth,
} from "@lifeline/shared";
import { z } from "zod";

// What an address can ask for. Used by the web server too, so not a client file.
export type Params = Record<string, string | string[] | undefined>;

const optional = <T extends z.ZodType>(schema: T) => schema.optional().catch(undefined);
const memoriesSchema = z.object({
  q: optional(z.string()),
  collection: optional(z.uuid()),
  tag: optional(z.string().min(1)),
  type: optional(z.enum(MEMORY_TYPES)),
  favourites: optional(z.literal("on")),
  deleted: optional(z.uuid()),
});
export type MemoriesParams = z.infer<typeof memoriesSchema>;
export const readMemoriesParams = (params: Params): MemoriesParams => memoriesSchema.parse(params);

export const FIRST_YEAR = 1900;
export const LAST_YEAR = 2200;
const yearSchema = z.coerce.number().int().min(FIRST_YEAR).max(LAST_YEAR);
const monthSchema = z.coerce.number().int().min(1).max(12);

export interface CalendarParams {
  now: LocalDate;
  month: YearMonth;
  day: LocalDate | null;
}

export function readCalendarParams(params: Params): CalendarParams {
  const now = today();
  const month = {
    year: yearSchema.catch(Number(now.slice(0, 4))).parse(params.year),
    month: monthSchema.catch(Number(now.slice(5, 7))).parse(params.month),
  };
  const { day } = params;
  const isInMonth =
    typeof day === "string" && isLocalDate(day) && day.startsWith(firstDayOf(month).slice(0, 7));
  return { now, month, day: isInMonth ? day : null };
}

export function readDate(value: Params[string]): LocalDate | undefined {
  return typeof value === "string" && isLocalDate(value) ? value : undefined;
}
