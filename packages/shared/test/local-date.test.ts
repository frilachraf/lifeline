import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addDays,
  daysBetween,
  formatLocalDate,
  fromEpochDay,
  isLocalDate,
  parseLocalDate,
  today,
  toEpochDay,
} from "../src";

const d = parseLocalDate;

describe("isLocalDate", () => {
  it.each(["2004-02-29", "2000-02-29", "2026-12-31"])("accepts %s", (value) => {
    expect(isLocalDate(value)).toBe(true);
  });
  it.each([
    "2005-02-29",
    "1900-02-29",
    "2023-13-01",
    "2023-00-10",
    "2023-04-31",
    "0050-01-01",
    "2023-1-1",
    "2023-01-01T00:00:00Z",
    "",
  ])("rejects %j", (value) => {
    expect(isLocalDate(value)).toBe(false);
  });
});

describe("in any timezone", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each(["Pacific/Kiritimati", "Pacific/Pago_Pago", "Africa/Casablanca", "America/New_York"])(
    "dates never shift in %s",
    (zone) => {
      vi.stubEnv("TZ", zone);
      expect(new Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);
      expect(formatLocalDate(d("2004-01-01"))).toBe("1 January 2004");
      expect(fromEpochDay(toEpochDay(d("2004-01-01")))).toBe("2004-01-01");
      expect(today(new Date(2024, 5, 9, 0, 5))).toBe("2024-06-09");
      expect(today(new Date(2024, 5, 9, 23, 55))).toBe("2024-06-09");
    },
  );
});

describe("arithmetic", () => {
  it("round-trips every day from 2004 to 2030", () => {
    const start = toEpochDay(d("2004-01-01"));
    const end = toEpochDay(d("2030-12-31"));
    let previous = "";
    for (let day = start; day <= end; day++) {
      const date = fromEpochDay(day);
      expect(toEpochDay(date)).toBe(day);
      expect(date > previous).toBe(true);
      previous = date;
    }
  });
  it("crosses leap days, years and 1970", () => {
    expect(addDays(d("2004-02-28"), 1)).toBe("2004-02-29");
    expect(addDays(d("2004-12-31"), 1)).toBe("2005-01-01");
    expect(addDays(d("1970-01-01"), -1)).toBe("1969-12-31");
    expect(daysBetween(d("2004-01-01"), d("2005-01-01"))).toBe(366);
    expect(daysBetween(d("2005-01-01"), d("2004-01-01"))).toBe(-366);
  });
});

describe("formatLocalDate", () => {
  it("shows only what is known", () => {
    expect(formatLocalDate(d("2017-06-09"))).toBe("9 June 2017");
    expect(formatLocalDate(d("2017-06-01"), "month")).toBe("June 2017");
    expect(formatLocalDate(d("2017-01-01"), "year")).toBe("2017");
  });
});
