import { describe, expect, it } from "vitest";
import {
  clampZoom,
  DEFAULT_ZOOM,
  dateToX,
  layoutBars,
  layoutCards,
  MAX_ZOOM,
  type Memory,
  MIN_ZOOM,
  moveMemory,
  parseLocalDate,
  resizeMemory,
  type Scale,
  shiftMemory,
  ticksBetween,
  timelineRange,
  xToDate,
} from "../src";

const day = parseLocalDate;
const today = day("2026-12-26");

function memory(fields: Partial<Memory> = {}): Memory {
  return {
    id: "m",
    title: "",
    description: "",
    type: "event",
    startDate: day("2017-06-09"),
    endDate: null,
    datePrecision: "day",
    categoryId: null,
    isFavorite: false,
    metadata: {},
    tags: [],
    attachments: [],
    revision: 1,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    ...fields,
  };
}

describe("scale", () => {
  it("returns to the same day at every zoom", () => {
    for (const pxPerDay of [MIN_ZOOM, 0.1, DEFAULT_ZOOM, 3.7, MAX_ZOOM]) {
      const scale: Scale = { start: day("2004-01-01"), pxPerDay };
      for (const date of ["2004-01-01", "2004-02-29", "2017-06-09", "2026-12-31"].map(day)) {
        expect(xToDate(dateToX(date, scale), scale)).toBe(date);
      }
    }
  });
  it("keeps zoom within limits", () => {
    expect([clampZoom(0), clampZoom(1), clampZoom(1e9)]).toEqual([MIN_ZOOM, 1, MAX_ZOOM]);
  });
  it("covers the birthday, every memory and some future", () => {
    expect(timelineRange([], today, day("2004-03-14"))).toEqual({
      start: "2004-01-01",
      end: "2028-12-31",
    });
    const memories = [memory({ startDate: day("1998-05-01"), endDate: day("2040-01-01") })];
    expect(timelineRange(memories, today, null)).toEqual({
      start: "1998-01-01",
      end: "2042-12-31",
    });
  });
});

describe("ticks", () => {
  const labels = (from: string, to: string, zoom: number) =>
    ticksBetween(day(from), day(to), zoom)
      .filter((tick) => tick.label)
      .map((tick) => tick.label);

  it("goes from years to months to days as you zoom in", () => {
    expect(labels("2004-01-01", "2008-12-31", DEFAULT_ZOOM)).toEqual([
      "2004",
      "2005",
      "2006",
      "2007",
      "2008",
    ]);
    expect(labels("2017-01-01", "2017-12-31", 0.6)).toEqual(["2017", "Apr", "Jul", "Oct"]);
    expect(labels("2017-05-01", "2017-07-31", 2)).toEqual(["May", "Jun", "Jul"]);
    expect(labels("2017-02-01", "2017-03-02", 6)).toEqual(["Feb", "6", "11", "16", "21", "Mar"]);
    expect(labels("2017-06-08", "2017-06-10", 48)).toEqual(["8", "9", "10"]);
  });
  it("never lets labels touch", () => {
    for (let zoom = MIN_ZOOM; zoom < MAX_ZOOM; zoom *= 1.3) {
      const scale = { start: day("2015-01-01"), pxPerDay: zoom };
      const xs = ticksBetween(scale.start, day("2018-12-31"), zoom)
        .filter((tick) => tick.label)
        .map((tick) => dateToX(tick.date, scale));
      for (const [index, x] of xs.entries()) {
        if (index > 0) expect(x - (xs[index - 1] ?? 0)).toBeGreaterThan(24);
      }
    }
  });
});

describe("bars", () => {
  const scale: Scale = { start: day("2004-01-01"), pxPerDay: 1 };
  const bars = (memories: Memory[], label = 0) => layoutBars(memories, scale, today, () => label);
  const period = (id: string, start: string, end: string | null) =>
    memory({ id, type: "period", startDate: day(start), endDate: end ? day(end) : null });

  it("shares a lane only when nothing overlaps", () => {
    const memories = [
      period("a", "2010-01-01", "2016-06-30"),
      period("b", "2016-06-30", "2019-06-30"),
      period("c", "2019-08-01", "2023-06-30"),
    ];
    expect(bars(memories).map(({ memory, lane }) => [memory.id, lane])).toEqual([
      ["a", 0],
      ["b", 1],
      ["c", 0],
    ]);
    expect(bars(memories, 5000).map(({ lane }) => lane)).toEqual([0, 1, 2]);
  });
  it("includes the last day, and runs to today while a period is going on", () => {
    expect(bars([period("a", "2010-01-01", "2010-01-10")])[0]?.width).toBe(10);
    expect(bars([period("a", "2026-12-17", null)])[0]?.width).toBe(10);
  });
  it("leaves out single days", () => {
    expect(bars([memory()])).toEqual([]);
  });
});

describe("cards", () => {
  const scale: Scale = { start: day("2004-01-01"), pxPerDay: 1 };
  it("fills the rows, then stacks, and loses nothing", () => {
    const memories = Array.from({ length: 5 }, (_, index) => memory({ id: `${index}` }));
    const stacks = layoutCards(memories, scale, 2, 150);
    expect(stacks.map(({ row, memories }) => [row, memories.length])).toEqual([
      [0, 4],
      [1, 1],
    ]);
  });
  it("alternates sides, and uses outer rows only when it must", () => {
    const rowsAt = (gap: number) =>
      layoutCards(
        Array.from({ length: 5 }, (_, i) =>
          memory({ id: `${i}`, startDate: xToDate(i * gap, scale) }),
        ),
        scale,
        4,
        150,
      ).map(({ row }) => row);
    expect(rowsAt(400)).toEqual([0, 1, 0, 1, 0]);
    expect(rowsAt(60)).toEqual([0, 1, 2, 0, 1]);
  });
  it("never overlaps cards in a row", () => {
    const memories = Array.from({ length: 400 }, (_, index) =>
      memory({ id: `${index}`, startDate: xToDate((index * 7919) % 8000, scale) }),
    );
    const stacks = layoutCards(memories, scale, 4, 150);
    expect(stacks.flatMap((stack) => stack.memories)).toHaveLength(400);
    for (const row of [0, 1, 2, 3]) {
      const xs = stacks.filter((stack) => stack.row === row).map(({ x }) => x);
      for (const [index, x] of xs.entries()) {
        if (index > 0) expect(x - (xs[index - 1] ?? 0)).toBeGreaterThanOrEqual(150);
      }
    }
  });
  it("puts an approximate date in the middle of its year", () => {
    const [stack] = layoutCards(
      [memory({ datePrecision: "year", startDate: day("2005-01-01") })],
      scale,
      1,
      150,
    );
    expect(stack?.x).toBe(366 + 182.5);
  });
});

describe("moving", () => {
  it("keeps the length of an interval", () => {
    const trip = memory({ startDate: day("2022-10-06"), endDate: day("2022-10-12") });
    expect(moveMemory(trip, day("2022-12-29"))).toEqual({
      startDate: "2022-12-29",
      endDate: "2023-01-04",
    });
  });
  it("moves approximate dates by whole months or years", () => {
    const years = memory({
      datePrecision: "year",
      startDate: day("2010-01-01"),
      endDate: day("2016-12-31"),
    });
    expect(moveMemory(years, day("2012-08-20"))).toEqual({
      startDate: "2012-01-01",
      endDate: "2018-12-31",
    });
    const month = memory({
      datePrecision: "month",
      startDate: day("2024-06-01"),
      endDate: day("2024-08-31"),
    });
    expect(moveMemory(month, day("2024-12-09"))).toEqual({
      startDate: "2024-12-01",
      endDate: "2025-02-28",
    });
    expect(shiftMemory(month, -6).startDate).toBe("2023-12-01");
  });
});

describe("resizing", () => {
  const period = memory({
    type: "period",
    startDate: day("2024-06-03"),
    endDate: day("2024-08-30"),
  });
  it("changes one end only", () => {
    expect(resizeMemory(period, "end", day("2024-09-15"), today)).toEqual({
      startDate: "2024-06-03",
      endDate: "2024-09-15",
    });
    expect(resizeMemory(period, "start", day("2024-05-01"), today)).toEqual({
      startDate: "2024-05-01",
      endDate: "2024-08-30",
    });
  });
  it("never lets the ends cross", () => {
    expect(resizeMemory(period, "end", day("2020-01-01"), today).endDate).toBe("2024-06-03");
    expect(resizeMemory(period, "start", day("2025-01-01"), today).startDate).toBe("2024-08-30");
  });
  it("ends a period that was going on, and keeps one that is only moved at the start", () => {
    const ongoing = memory({ type: "period", startDate: day("2024-06-03") });
    expect(resizeMemory(ongoing, "end", day("2025-01-01"), today).endDate).toBe("2025-01-01");
    expect(resizeMemory(ongoing, "start", day("2024-01-01"), today).endDate).toBeNull();
  });
  it("snaps to whole units", () => {
    const years = { ...period, datePrecision: "year" as const };
    expect(resizeMemory(years, "end", day("2025-03-04"), today).endDate).toBe("2025-12-31");
  });
});
