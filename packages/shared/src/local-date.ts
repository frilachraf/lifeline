import { z } from "zod";

/**
 * A calendar date with no time or timezone, as `YYYY-MM-DD`.
 *
 * Memories happened on a day, not at an instant. Storing them as `Date` would
 * shift them by a day for anyone west or east of UTC, so `Date` is only used
 * here, internally and always in UTC, to do calendar arithmetic.
 *
 * The format sorts correctly as plain text.
 */
export type LocalDate = string & { readonly __brand: "LocalDate" };

export type DatePrecision = "day" | "month" | "year";

const MS_PER_DAY = 86_400_000;
const PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isLocalDate(value: string): value is LocalDate {
  const match = PATTERN.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  // Date.UTC reads years 0-99 as 1900-1999, and no memory is that old.
  if (year < 1000) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  // Rejects dates such as 2023-02-30, which Date silently rolls into March.
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function parseLocalDate(value: string): LocalDate {
  if (!isLocalDate(value)) throw new RangeError(`Not a valid date: "${value}"`);
  return value;
}

/** Today's date on the user's own calendar. */
export function today(now: Date = new Date()): LocalDate {
  const pad = (n: number) => String(n).padStart(2, "0");
  return parseLocalDate(`${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`);
}

/** Whole days since 1970-01-01. The timeline scale is built on this number. */
export function toEpochDay(date: LocalDate): number {
  return Date.parse(`${date}T00:00:00Z`) / MS_PER_DAY;
}

export function fromEpochDay(epochDay: number): LocalDate {
  return parseLocalDate(new Date(Math.floor(epochDay) * MS_PER_DAY).toISOString().slice(0, 10));
}

export function addDays(date: LocalDate, days: number): LocalDate {
  return fromEpochDay(toEpochDay(date) + days);
}

/** Days from `a` to `b`; negative when `b` is earlier. */
export function daysBetween(a: LocalDate, b: LocalDate): number {
  return toEpochDay(b) - toEpochDay(a);
}

/** Formats a date only as exactly as it is known: "9 June 2017", "June 2017" or "2017". */
export function formatLocalDate(
  date: LocalDate,
  precision: DatePrecision = "day",
  locale = "en-GB",
): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    year: "numeric",
    ...(precision !== "year" && { month: "long" }),
    ...(precision === "day" && { day: "numeric" }),
  }).format(toEpochDay(date) * MS_PER_DAY);
}

export const localDateSchema = z
  .string()
  .refine(isLocalDate, { error: "Enter a valid date." })
  .transform((value) => value as LocalDate);
