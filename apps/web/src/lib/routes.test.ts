import { expect, it } from "vitest";
import { isPublicPath, safeRedirect } from "./routes";

it.each(["/", "/reset-password", "/timeline?year=2004"])("keeps %s", (path) => {
  expect(safeRedirect(path)).toBe(path);
});

it.each([
  "https://evil.example",
  "//evil.example",
  "/\\evil.example",
  "/\t/evil.example",
  "/.//evil.example",
  "javascript:alert(1)",
  "",
  null,
  undefined,
  ["/a"],
])("replaces %j with the home page", (value) => {
  expect(safeRedirect(value)).toBe("/");
});

it("treats every page as private unless it is listed", () => {
  expect(isPublicPath("/login")).toBe(true);
  expect(isPublicPath("/")).toBe(false);
  expect(isPublicPath("/login/other")).toBe(false);
});
