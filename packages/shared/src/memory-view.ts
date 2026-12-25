import { formatLocalDate, type LocalDate, toEpochDay } from "./local-date";
import type { Memory } from "./memory";

// How a memory is described on screen, shared by every app.

/** A title is optional, so fall back to the first line of the description. */
export function memoryTitle(memory: Pick<Memory, "title" | "description">): string {
  if (memory.title) return memory.title;
  const firstLine = memory.description.trim().split("\n", 1)[0] ?? "";
  if (!firstLine) return "Untitled memory";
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
  return format.formatRange(toEpochDay(startDate) * 86_400_000, toEpochDay(endDate) * 86_400_000);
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

/** Whether a memory belongs on this exact day. Approximate dates never do. */
export function happenedOn(memory: Memory, day: LocalDate): boolean {
  if (memory.datePrecision !== "day") return false;
  return memory.startDate <= day && day <= (memory.endDate ?? memory.startDate);
}
