import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./person";

/** WCAG 2.2 at level AA, as far as a tool can check it. */
async function check(page: Page, where: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  const found = violations.map(
    ({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target.join(" ")).join(" | ")}`,
  );
  expect.soft(found, where).toEqual([]);
}

const PAGES = [
  "/",
  "/calendar",
  "/memories",
  "/memories/new",
  "/photos",
  "/collections",
  "/settings",
];

for (const colorScheme of ["light", "dark"] as const) {
  for (const width of [390, 1440]) {
    test(`every page can be used by everyone: ${colorScheme}, ${width} wide`, async ({
      page,
      person,
    }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: 900 });
      const { data, error } = await person.admin
        .from("memories")
        .insert(
          [
            { title: "Coast", start_date: "2026-05-01", is_favorite: true },
            {
              title: "School",
              description: "Every morning by bus.",
              memory_type: "period" as const,
              start_date: "2025-09-01",
            },
            {
              memory_type: "sticker" as const,
              start_date: "2026-02-01",
              metadata: { sticker: "star" },
            },
          ].map((row) => ({
            user_id: person.id,
            title: "",
            description: "",
            memory_type: "event" as const,
            is_favorite: false,
            metadata: {},
            ...row,
          })),
        )
        .select("id");
      if (error) throw error;
      await person.admin.from("categories").insert({ user_id: person.id, name: "Summers" });

      for (const path of [...PAGES, `/memories/${data[0]?.id}`, `/memories/${data[0]?.id}/edit`]) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await check(page, path);
      }
      if (width > 1000) {
        await page.goto("/");
        await page
          .getByRole("button", { name: /School/ })
          .first()
          .click();
        await expect(page.getByRole("complementary", { name: "Inspector" })).toBeVisible();
        await check(page, "inspector");
      }
    });
  }
}

test("the pages before signing in can be used by everyone", async ({ page }) => {
  for (const path of ["/login", "/signup", "/forgot-password"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await check(page, path);
  }
});
