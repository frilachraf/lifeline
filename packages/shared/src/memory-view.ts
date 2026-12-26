import { formatLocalDate, type LocalDate, toEpochDay } from "./local-date";
import type { Memory } from "./memory";
import { firstDayOf, lastDayOf, type YearMonth } from "./month";

// How a memory is described on screen, shared by every app.

const UNTITLED: Record<Memory["type"], string> = {
  event: "Untitled memory",
  period: "Untitled period",
  note: "Untitled note",
  photo: "Photograph",
  video: "Video",
  sticker: "Sticker",
  milestone: "Untitled milestone",
};

/** A title is optional, so fall back to the first line of the description. */
export function memoryTitle(memory: Pick<Memory, "title" | "description" | "type">): string {
  if (memory.title) return memory.title;
  const firstLine = memory.description.trim().split("\n", 1)[0] ?? "";
  if (!firstLine) return UNTITLED[memory.type];
  const characters = Array.from(firstLine);
  return characters.length > 60 ? `${characters.slice(0, 60).join("").trimEnd()}…` : firstLine;
}

/** "9 June 2017", "6–12 October 2022", "2004–2011" or "Since 2024". */
export function memoryDates(
  memory: Pick<Memory, "type" | "startDate" | "endDate" | "datePrecision">,
  locale = "en-GB",
): string {
  const { startDate, endDate, datePrecision } = memory;
  if (endDate === null) {
    const start = formatLocalDate(startDate, datePrecision, locale);
    return memory.type === "period" ? `Since ${start}` : start;
  }
  const format = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    year: "numeric",
    ...(datePrecision !== "year" && { month: "long" }),
    ...(datePrecision === "day" && { day: "numeric" }),
  });
  const [from, to] = [toEpochDay(startDate) * 86_400_000, toEpochDay(endDate) * 86_400_000];
  // Hermes, the engine on Android, does not have formatRange.
  return typeof format.formatRange === "function"
    ? evenDash(format.formatRange(from, to))
    : joinRange(format.format(from), format.format(to));
}

/** "6 October 2022" and "12 October 2022" as "6–12 October 2022": what both end with is said once. */
export function joinRange(start: string, end: string): string {
  if (start === end) return start;
  const [first, last] = [start.split(" "), end.split(" ")];
  while (first.length > 1 && first.at(-1) === last.at(-1)) {
    first.pop();
    last.pop();
  }
  return evenDash(`${first.join(" ")} – ${end}`);
}

/**
 * Browsers and Node put different spaces around the dash. The server and the
 * page must write the same text, so: "2010–2016", but "May – June 2016".
 */
function evenDash(range: string): string {
  const [start = "", end] = range.split(/\s*–\s*/);
  if (end === undefined) return range;
  return /^\d+$/.test(start) ? `${start}–${end}` : `${start} – ${end}`;
}

/** Groups memories by the year they started, keeping the order they came in. */
export function groupByYear(memories: Memory[]): { year: string; memories: Memory[] }[] {
  const groups = new Map<string, Memory[]>();
  for (const memory of memories) {
    const year = memory.startDate.slice(0, 4);
    const group = groups.get(year);
    if (group) group.push(memory);
    else groups.set(year, [memory]);
  }
  return Array.from(groups, ([year, items]) => ({ year, memories: items }));
}

/** Whether a memory touches this month. Ones known only by year never do. */
export function happenedInMonth(memory: Memory, month: YearMonth): boolean {
  if (memory.datePrecision === "year") return false;
  return (
    memory.startDate <= lastDayOf(month) &&
    (memory.endDate ?? memory.startDate) >= firstDayOf(month)
  );
}

/** Whether a memory belongs on this exact day. Approximate dates never do. */
export function happenedOn(memory: Memory, day: LocalDate): boolean {
  if (memory.datePrecision !== "day") return false;
  return memory.startDate <= day && day <= (memory.endDate ?? memory.startDate);
}

/** Groups by year and then month, keeping the order. Dates known only by year have no month. */
export function groupByMonth(
  memories: Memory[],
): { year: string; months: { key: string; name: string; memories: Memory[] }[] }[] {
  return groupByYear(memories).map(({ year, memories }) => {
    const months = new Map<string, Memory[]>();
    for (const memory of memories) {
      const key = memory.datePrecision === "year" ? year : memory.startDate.slice(0, 7);
      const group = months.get(key);
      if (group) group.push(memory);
      else months.set(key, [memory]);
    }
    return {
      year,
      months: Array.from(months, ([key, items]) => ({
        key,
        name: key === year ? "Sometime this year" : monthName(items[0]?.startDate),
        memories: items,
      })),
    };
  });
}

function monthName(date: LocalDate | undefined): string {
  if (!date) return "";
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "long" }).format(
    toEpochDay(date) * 86_400_000,
  );
}
