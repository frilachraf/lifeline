import { describe, expect, it } from "vitest";
import {
  addMonths,
  groupByYear,
  happenedOn,
  lastDayOf,
  type Memory,
  memoryDates,
  memoryTitle,
  parseLocalDate,
  weeksOf,
} from "../src";

function memory(fields: Partial<Memory>): Memory {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    title: "",
    description: "",
    type: "event",
    startDate: parseLocalDate("2017-06-09"),
    endDate: null,
    datePrecision: "day",
    categoryId: null,
    isFavorite: false,
    metadata: {},
    createdAt: "",
    updatedAt: "",
    ...fields,
  };
}

describe("months", () => {
  it("lays June 2017 out as in the Figma calendar", () => {
    const weeks = weeksOf({ year: 2017, month: 6 });
    expect(weeks).toHaveLength(5);
    expect(weeks[0]?.map((day) => day?.slice(8) ?? "")).toEqual([
      "",
      "",
      "",
      "01",
      "02",
      "03",
      "04",
    ]);
    expect(weeks[4]?.map((day) => day?.slice(8) ?? "")).toEqual([
      "26",
      "27",
      "28",
      "29",
      "30",
      "",
      "",
    ]);
  });

  it("works before 1970 and in leap years", () => {
    // 1 February 1960 was a Monday.
    expect(weeksOf({ year: 1960, month: 2 })[0]?.[0]).toBe("1960-02-01");
    expect(lastDayOf({ year: 2004, month: 2 })).toBe("2004-02-29");
    expect(lastDayOf({ year: 2026, month: 12 })).toBe("2026-12-31");
  });

  it("crosses year boundaries", () => {
    expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(addMonths({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
  });
});

describe("memory text", () => {
  it("falls back to the description when there is no title", () => {
    expect(memoryTitle({ title: "Paris", description: "x" })).toBe("Paris");
    expect(memoryTitle({ title: "", description: "First line\nsecond" })).toBe("First line");
    expect(memoryTitle({ title: "", description: "" })).toBe("Untitled memory");
    expect(memoryTitle({ title: "", description: "a".repeat(80) })).toBe(`${"a".repeat(60)}…`);
  });

  it("describes dates and ranges only as exactly as they are known", () => {
    // Intl puts thin spaces around some dashes.
    const text = (fields: Partial<Memory>) => memoryDates(memory(fields)).replace(/\s*–\s*/g, "–");
    const endDate = parseLocalDate("2022-10-12");
    expect(text({})).toBe("9 June 2017");
    expect(text({ startDate: parseLocalDate("2022-10-06"), endDate })).toBe("6–12 October 2022");
    expect(text({ endDate, datePrecision: "year" })).toBe("2017–2022");
    expect(text({ type: "period", datePrecision: "year" })).toBe("Since 2017");
  });
});

it("groups by year in the given order", () => {
  const [a, b, c] = ["2022-05-01", "2022-01-01", "2004-01-01"].map((date) =>
    memory({ startDate: parseLocalDate(date) }),
  ) as [Memory, Memory, Memory];
  expect(groupByYear([a, b, c])).toEqual([
    { year: "2022", memories: [a, b] },
    { year: "2004", memories: [c] },
  ]);
});

it("puts a memory on every day it covers, but never guesses a day", () => {
  const trip = memory({ endDate: parseLocalDate("2017-06-11") });
  expect(happenedOn(trip, parseLocalDate("2017-06-11"))).toBe(true);
  expect(happenedOn(trip, parseLocalDate("2017-06-12"))).toBe(false);
  expect(happenedOn(memory({ datePrecision: "month" }), parseLocalDate("2017-06-09"))).toBe(false);
});
