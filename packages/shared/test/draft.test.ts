import { afterEach, describe, expect, it, vi } from "vitest";
import { checkDraft, type MemoryDraft, memoryDates, parseLocalDate } from "../src";

const draft: MemoryDraft = {
  title: "Coast",
  description: "",
  type: "event",
  startDate: "2020-05-01",
  endDate: null,
  datePrecision: "day",
  categoryId: null,
  isFavorite: false,
  sticker: undefined,
  metadata: { sticker: "cup", size: 2 },
};

describe("checkDraft", () => {
  it("replaces only the sticker in what the memory had before", () => {
    expect(checkDraft(draft, { fileCount: 0 }).input?.metadata).toEqual({ size: 2 });
    expect(checkDraft({ ...draft, sticker: "star" }, { fileCount: 0 }).input?.metadata).toEqual({
      size: 2,
      sticker: "star",
    });
  });

  it("needs words, a photograph or a sticker", () => {
    const blank = { ...draft, title: " " };
    expect(checkDraft(blank, { fileCount: 0 }).errors).toHaveProperty("description");
    expect(checkDraft(blank, { fileCount: 1 }).errors).toBeNull();
    expect(checkDraft({ ...blank, type: "sticker" }, { fileCount: 0 }).errors).toEqual({
      sticker: "Choose a sticker.",
    });
  });

  it("names every field that is wrong", () => {
    const { errors } = checkDraft(
      { ...draft, endDate: "2019-01-01" },
      { fileCount: 0, newCollection: " " },
    );
    expect(Object.keys(errors ?? {}).sort()).toEqual(["collection", "endDate"]);
  });
});

describe("date ranges without formatRange", () => {
  afterEach(() => vi.restoreAllMocks());

  it("read the same as with it", () => {
    const ranges = [
      ["2022-10-06", "2022-10-12", "day"],
      ["2022-10-06", "2022-11-12", "day"],
      ["2021-10-06", "2022-10-06", "day"],
      ["2022-10-06", "2022-10-06", "day"],
      ["2016-05-01", "2016-06-30", "month"],
      ["2015-05-01", "2016-05-31", "month"],
      ["2010-01-01", "2016-12-31", "year"],
      ["2010-01-01", "2010-12-31", "year"],
    ] as const;
    const write = () =>
      ranges.map(([start, end, datePrecision]) =>
        memoryDates({
          type: "event",
          startDate: parseLocalDate(start),
          endDate: parseLocalDate(end),
          datePrecision,
        }),
      );
    const expected = write();
    // The types say that it is always there.
    const prototype = Intl.DateTimeFormat.prototype as { formatRange?: unknown };
    vi.spyOn(prototype, "formatRange", "get").mockReturnValue(undefined);
    expect(write()).toEqual(expected);
  });
});
