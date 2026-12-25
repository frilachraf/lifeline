import { addDays, type LocalDate, parseLocalDate, toEpochDay } from "./local-date";

/** A calendar month. `month` is 1 to 12. */
export interface YearMonth {
  year: number;
  month: number;
}

export function firstDayOf({ year, month }: YearMonth): LocalDate {
  return parseLocalDate(`${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-01`);
}

export function lastDayOf(month: YearMonth): LocalDate {
  return addDays(firstDayOf(addMonths(month, 1)), -1);
}

export function addMonths({ year, month }: YearMonth, count: number): YearMonth {
  const index = year * 12 + (month - 1) + count;
  return { year: Math.floor(index / 12), month: (((index % 12) + 12) % 12) + 1 };
}

/** The month as weeks from Monday to Sunday. Null pads days outside the month. */
export function weeksOf(month: YearMonth): (LocalDate | null)[][] {
  const first = firstDayOf(month);
  const last = lastDayOf(month);
  // 1970-01-01 was a Thursday, so adding 3 makes Monday 0.
  const leading = (((toEpochDay(first) + 3) % 7) + 7) % 7;
  const days: (LocalDate | null)[] = Array(leading).fill(null);
  for (let day = first; day <= last; day = addDays(day, 1)) days.push(day);
  while (days.length % 7 !== 0) days.push(null);
  return Array.from({ length: days.length / 7 }, (_, week) => days.slice(week * 7, week * 7 + 7));
}
