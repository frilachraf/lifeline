import { describe, expect, it } from "vitest";
import {
  addMonths,
  cleanTags,
  endOfUnit,
  fileProblem,
  filterMemories,
  groupByYear,
  happenedInMonth,
  happenedOn,
  lastDayOf,
  type Memory,
  memoryDates,
  memoryInputSchema,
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
    tags: [],
    attachments: [],
    revision: 1,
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
    expect(memoryTitle({ title: "Paris", description: "x", type: "event" })).toBe("Paris");
    expect(memoryTitle({ title: "", description: "First line\nsecond", type: "event" })).toBe(
      "First line",
    );
    expect(memoryTitle({ title: "", description: "", type: "event" })).toBe("Untitled memory");
    expect(memoryTitle({ title: "", description: "a".repeat(80), type: "event" })).toBe(
      `${"a".repeat(60)}…`,
    );
  });

  it("describes dates and ranges only as exactly as they are known", () => {
    // Intl puts thin spaces around some dashes.
    const text = (fields: Partial<Memory>) => memoryDates(memory(fields));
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

it("lists a memory in the months it touches", () => {
  const trip = memory({ endDate: parseLocalDate("2017-07-02") });
  expect([5, 6, 7, 8].map((month) => happenedInMonth(trip, { year: 2017, month }))).toEqual([
    false,
    true,
    true,
    false,
  ]);
  const year = memory({ datePrecision: "year" });
  expect(happenedInMonth(year, { year: 2017, month: 6 })).toBe(false);
});

describe("approximate dates", () => {
  it("finds the end of a month, including February", () => {
    expect(endOfUnit(parseLocalDate("2004-02-10"), "month")).toBe("2004-02-29");
    expect(endOfUnit(parseLocalDate("2026-12-31"), "month")).toBe("2026-12-31");
  });
  it("are stored from the first day to the last", () => {
    const saved = memoryInputSchema.parse({
      startDate: "2010-09-14",
      endDate: "2016-06-02",
      datePrecision: "year",
    });
    expect([saved.startDate, saved.endDate]).toEqual(["2010-01-01", "2016-12-31"]);
  });
});

describe("search", () => {
  const memories = [
    memory({ id: "a", title: "Été à Paris", tags: ["Travel"], isFavorite: true }),
    memory({ id: "b", description: "Rain on the window", type: "note", categoryId: "c1" }),
  ];
  const find = (filter: Parameters<typeof filterMemories>[1]) =>
    filterMemories(memories, filter).map(({ id }) => id);

  it("ignores accents, capitals and word order", () => {
    expect(find({ text: "paris ETE" })).toEqual(["a"]);
    expect(find({ text: "paris rain" })).toEqual([]);
  });
  it("looks in tags, descriptions and dates", () => {
    expect(find({ text: "travel" })).toEqual(["a"]);
    expect(find({ text: "window" })).toEqual(["b"]);
    expect(find({ text: "june 2017" })).toEqual(["a", "b"]);
  });
  it("combines filters", () => {
    expect(find({})).toEqual(["a", "b"]);
    expect(find({ favoritesOnly: true })).toEqual(["a"]);
    expect(find({ type: "note", collectionId: "c1" })).toEqual(["b"]);
    expect(find({ tag: "travel", type: "note" })).toEqual([]);
  });
});

it("cleans tags without changing how they were first written", () => {
  expect(cleanTags([" School  trip", "school trip", "", "Été"])).toEqual(["School trip", "Été"]);
});

it("explains why a file cannot be added", () => {
  const file = { name: "a.jpg", type: "image/jpeg", size: 10 };
  expect(fileProblem(file)).toBeNull();
  expect(fileProblem({ ...file, name: "a.HEIC", type: "" })).toContain("HEIC");
  expect(fileProblem({ ...file, type: "application/pdf" })).toContain("isn’t a photo");
  expect(fileProblem({ ...file, size: 60 * 1024 * 1024 })).toContain("50 MB");
});
