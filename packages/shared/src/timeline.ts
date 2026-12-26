import {
  addDays,
  daysBetween,
  endOfUnit,
  fromEpochDay,
  type LocalDate,
  parseLocalDate,
  startOfUnit,
  toEpochDay,
} from "./local-date";
import type { Memory } from "./memory";

// The geometry of the horizontal timeline. No DOM and no React, so all of it is
// tested directly. Distances are in pixels from the first day of the timeline.

/** Pixels per day at "100%": a year is about as wide as a card, as in Figma. */
export const DEFAULT_ZOOM = 0.4;
export const MIN_ZOOM = 0.02;
export const MAX_ZOOM = 48;

export function clampZoom(pxPerDay: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, pxPerDay));
}

export interface Scale {
  /** The day at x = 0. */
  start: LocalDate;
  pxPerDay: number;
}

export function dateToX(date: LocalDate, { start, pxPerDay }: Scale): number {
  return daysBetween(start, date) * pxPerDay;
}

/** The day that contains this point. */
export function xToDate(x: number, { start, pxPerDay }: Scale): LocalDate {
  // Without the small nudge, 3 days × 0.1 px gives a point just inside day 2.
  return fromEpochDay(toEpochDay(start) + Math.floor(x / pxPerDay + 1e-6));
}

/** Whole years, from the first memory or birthday until a little after today. */
export function timelineRange(
  memories: Pick<Memory, "startDate" | "endDate">[],
  today: LocalDate,
  birthday: LocalDate | null,
): { start: LocalDate; end: LocalDate } {
  let first = birthday ?? today;
  let last = today;
  for (const { startDate, endDate } of memories) {
    if (startDate < first) first = startDate;
    if ((endDate ?? startDate) > last) last = endDate ?? startDate;
  }
  const lastYear = Number(last.slice(0, 4)) + 2;
  return { start: startOfUnit(first, "year"), end: parseLocalDate(`${lastYear}-12-31`) };
}

export interface Tick {
  date: LocalDate;
  level: "year" | "month" | "day";
  /** Empty for marks too close together to name. */
  label: string;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const YEAR_LABEL_PX = 62;
const MONTH_LABEL_PX = 44;
const DAY_LABEL_PX = 27;

/** The smallest step whose labels do not touch, or undefined when none fits. */
function stepFor(steps: number[], unitPx: number, labelPx: number): number | undefined {
  return steps.find((step) => step * unitPx >= labelPx);
}

/** Year, month and day marks between two dates, as fine as the zoom has room for. */
export function ticksBetween(from: LocalDate, to: LocalDate, pxPerDay: number): Tick[] {
  const ticks: Tick[] = [];
  const yearStep = stepFor([1, 2, 5, 10, 25, 50, 100], 365 * pxPerDay, YEAR_LABEL_PX) ?? 100;
  const monthStep = stepFor([1, 3], 30.4 * pxPerDay, MONTH_LABEL_PX);
  const dayStep = stepFor([1, 2, 5, 10], pxPerDay, DAY_LABEL_PX);

  for (let year = Number(from.slice(0, 4)); year <= Number(to.slice(0, 4)); year++) {
    for (let month = 0; month < (monthStep ? 12 : 1); month++) {
      const first = parseLocalDate(`${year}-${String(month + 1).padStart(2, "0")}-01`);
      if (monthStep && (endOfUnit(first, "month") < from || first > to)) continue;
      if (month === 0) {
        ticks.push({ date: first, level: "year", label: year % yearStep === 0 ? `${year}` : "" });
      } else {
        const isNamed = monthStep !== undefined && month % monthStep === 0;
        ticks.push({ date: first, level: "month", label: isNamed ? (MONTHS[month] ?? "") : "" });
      }
      if (!dayStep) continue;
      const days = Number(endOfUnit(first, "month").slice(8));
      for (let day = 1 + dayStep; day <= days; day += dayStep) {
        // Leave room for the name of the next month.
        if ((days + 1 - day) * pxPerDay < DAY_LABEL_PX) break;
        ticks.push({ date: addDays(first, day - 1), level: "day", label: `${day}` });
      }
    }
  }
  return ticks.filter(({ date }) => date >= from && date <= to);
}

/** Periods, and anything else that lasted more than a day, are drawn as bars. */
export function hasInterval(memory: Pick<Memory, "type" | "endDate">): boolean {
  return memory.type === "period" || memory.endDate !== null;
}

/** The last day to draw. A period that has not ended reaches today. */
export function intervalEnd(
  memory: Pick<Memory, "startDate" | "endDate">,
  today: LocalDate,
): LocalDate {
  if (memory.endDate) return memory.endDate;
  return memory.startDate > today ? memory.startDate : today;
}

export interface Bar {
  memory: Memory;
  x: number;
  width: number;
  /** 0 is closest to the axis. */
  lane: number;
}

/** Puts intervals in lanes so that neither bars nor their names overlap. */
export function layoutBars(
  memories: Memory[],
  scale: Scale,
  today: LocalDate,
  labelWidth: (memory: Memory) => number,
): Bar[] {
  const GAP = 10;
  const laneEnds: number[] = [];
  return memories
    .filter(hasInterval)
    .map((memory) => {
      const x = dateToX(memory.startDate, scale);
      const days = daysBetween(memory.startDate, intervalEnd(memory, today)) + 1;
      return { memory, x, width: Math.max(days * scale.pxPerDay, 4) };
    })
    .sort((a, b) => a.x - b.x || b.width - a.width)
    .map((bar) => {
      const right = bar.x + Math.max(bar.width, labelWidth(bar.memory)) + GAP;
      let lane = laneEnds.findIndex((end) => end <= bar.x);
      if (lane === -1) lane = laneEnds.length;
      laneEnds[lane] = right;
      return { ...bar, lane };
    });
}

export interface CardStack {
  /** The first is the card on top. The rest had no room of their own. */
  memories: Memory[];
  /** Where the date is on the axis. The card is centred on it. */
  x: number;
  row: number;
}

/**
 * Gives every card its own place in one of `rows` rows. Even rows are above the
 * axis and odd rows below it, from the inside out. When a stretch is full,
 * cards pile up on the nearest one, and zooming in separates them again.
 */
export function layoutCards(
  memories: Memory[],
  scale: Scale,
  rows: number,
  cardWidth: number,
): CardStack[] {
  const GAP = 14;
  const lastInRow: CardStack[] = [];
  const stacks: CardStack[] = [];
  const cards = memories
    .filter(({ type }) => type !== "period")
    .map((memory) => ({ memory, x: cardX(memory, scale) }))
    .sort((a, b) => a.x - b.x || a.memory.createdAt.localeCompare(b.memory.createdAt));

  for (const { memory, x } of cards) {
    const lastX = (row: number) => lastInRow[row]?.x ?? Number.NEGATIVE_INFINITY;
    let row = -1;
    // Rows come in pairs, one on each side of the axis. Taking the side that was
    // used longest ago alternates them, and outer pairs are only used when needed.
    for (let pair = 0; pair < rows && row === -1; pair += 2) {
      const best = pair + 1 < rows && lastX(pair + 1) < lastX(pair) ? pair + 1 : pair;
      if (lastX(best) + cardWidth + GAP <= x) row = best;
    }
    if (row !== -1) {
      const stack = { memories: [memory], x, row };
      lastInRow[row] = stack;
      stacks.push(stack);
    } else {
      lastInRow.reduce((a, b) => (b.x > a.x ? b : a)).memories.push(memory);
    }
  }
  return stacks;
}

/** Halfway through the day, month or year it happened in, however exactly it is known. */
function cardX(memory: Memory, scale: Scale): number {
  const start = dateToX(memory.startDate, scale);
  const end = dateToX(endOfUnit(memory.startDate, memory.datePrecision), scale) + scale.pxPerDay;
  return (start + end) / 2;
}

/** The items of a list sorted by `x` that touch a stretch of the timeline. */
export function visible<T extends { x: number }>(
  items: T[],
  left: number,
  right: number,
  reach: (item: T) => number,
): T[] {
  return items.filter((item) => item.x + reach(item) >= left && item.x - reach(item) <= right);
}

type Dates = Pick<Memory, "startDate" | "endDate">;
type Movable = Pick<Memory, "startDate" | "endDate" | "datePrecision" | "type">;

function addMonths(date: LocalDate, months: number): LocalDate {
  const index = Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1 + months;
  const year = Math.floor(index / 12);
  return parseLocalDate(`${year}-${String((index % 12) + 1).padStart(2, "0")}-01`);
}

/** Moves by a number of units of the memory's own precision: days, months or years. */
export function shiftMemory(memory: Movable, units: number): Dates {
  const { startDate, endDate, datePrecision } = memory;
  if (datePrecision === "day") {
    return { startDate: addDays(startDate, units), endDate: endDate && addDays(endDate, units) };
  }
  const months = datePrecision === "year" ? units * 12 : units;
  const first = (date: LocalDate) => addMonths(startOfUnit(date, "month"), months);
  return {
    startDate: startOfUnit(first(startDate), datePrecision),
    endDate: endDate && endOfUnit(first(endDate), datePrecision),
  };
}

/** Moves the memory so that it starts on `date`, as exactly as its date is known. */
export function moveMemory(memory: Movable, date: LocalDate): Dates {
  const { startDate, datePrecision } = memory;
  if (datePrecision === "day") return shiftMemory(memory, daysBetween(startDate, date));
  const years = Number(date.slice(0, 4)) - Number(startDate.slice(0, 4));
  if (datePrecision === "year") return shiftMemory(memory, years);
  return shiftMemory(memory, years * 12 + Number(date.slice(5, 7)) - Number(startDate.slice(5, 7)));
}

/** Drags one end of an interval. The ends can meet but never cross. */
export function resizeMemory(
  memory: Movable,
  edge: "start" | "end",
  date: LocalDate,
  today: LocalDate,
): Dates {
  const { startDate, endDate, datePrecision } = memory;
  if (edge === "end") {
    const last = date < startDate ? startDate : date;
    return { startDate, endDate: endOfUnit(last, datePrecision) };
  }
  const limit = endDate ?? intervalEnd(memory, today);
  return { startDate: startOfUnit(date > limit ? limit : date, datePrecision), endDate };
}
