import { describe, expect, it } from "vitest";
import {
  addDays,
  birthdaySchema,
  memoryInputSchema,
  quickMemorySchema,
  signInSchema,
  signUpSchema,
  today,
} from "../src";

describe("memoryInputSchema", () => {
  it("fills in defaults", () => {
    expect(memoryInputSchema.parse({ startDate: "2004-03-14" })).toEqual({
      title: "",
      description: "",
      type: "event",
      startDate: "2004-03-14",
      endDate: null,
      datePrecision: "day",
      categoryId: null,
      isFavorite: false,
      metadata: {},
    });
  });
  it("allows ongoing and single-day periods", () => {
    const base = { type: "period", startDate: "2019-09-01" };
    expect(memoryInputSchema.safeParse(base).success).toBe(true);
    expect(memoryInputSchema.safeParse({ ...base, endDate: "2019-09-01" }).success).toBe(true);
  });
  it("rejects an end before the start", () => {
    const result = memoryInputSchema.safeParse({ startDate: "2016-01-01", endDate: "2010-01-01" });
    expect(result.error?.issues[0]?.path).toEqual(["endDate"]);
  });
  it("reports an invalid date without throwing", () => {
    expect(memoryInputSchema.safeParse({ startDate: "2023-02-30" }).success).toBe(false);
  });
});

describe("quickMemorySchema", () => {
  it("needs a description that is more than spaces", () => {
    expect(quickMemorySchema.safeParse({ date: "2026-01-01", description: "  " }).success).toBe(
      false,
    );
    expect(quickMemorySchema.safeParse({ date: "2026-01-01", description: "Rain" }).success).toBe(
      true,
    );
  });
});

describe("birthdaySchema", () => {
  it("accepts the past and rejects the future and invalid dates", () => {
    expect(birthdaySchema.safeParse("2004-03-14").success).toBe(true);
    expect(birthdaySchema.safeParse(addDays(today(), 3)).success).toBe(false);
    expect(birthdaySchema.safeParse("1899-12-31").success).toBe(false);
    expect(birthdaySchema.safeParse("not a date").success).toBe(false);
  });
});

describe("auth schemas", () => {
  it("normalises email addresses", () => {
    expect(signInSchema.parse({ email: "  Me@Example.TEST ", password: "x" }).email).toBe(
      "me@example.test",
    );
  });
  it("limits new passwords by length and by bytes", () => {
    const account = { fullName: "A", email: "a@example.test" };
    expect(signUpSchema.safeParse({ ...account, password: "short" }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...account, password: "x".repeat(72) }).success).toBe(true);
    expect(signUpSchema.safeParse({ ...account, password: "é".repeat(37) }).success).toBe(false);
  });
});
