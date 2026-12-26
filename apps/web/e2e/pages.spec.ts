import { expect, type Page, test } from "@playwright/test";

const PAGES = [
  "/",
  "/calendar",
  "/memories",
  "/memories/new",
  "/photos",
  "/collections",
  "/settings",
];

// The seeded demo account, whose memories are the ones in the Figma prototype.
test.beforeEach(async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("demo@lifeline.test");
  await page.getByLabel("Password", { exact: true }).fill("lifeline-demo");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "My timeline" })).toBeVisible();
});

const background = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);

test("the phone timeline lists memories newest first and opens them", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText("2026");
  const years = await page.getByRole("heading", { level: 2 }).allTextContents();
  expect(years).toEqual([...years].sort().reverse());

  await page.getByRole("link", { name: /Into the mountains/ }).click();
  await expect(page.getByRole("heading", { name: "Into the mountains" })).toBeVisible();
  await expect(page.getByText("9 June 2017")).toBeVisible();
  await page.getByRole("link", { name: "Away from home" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Away from home" })).toBeVisible();
  await expect(page.getByText("3 of 10 memories.")).toBeVisible();
});

test("the index marks the current page", async ({ page }) => {
  const index = page.getByRole("navigation", { name: "The index" });
  for (const name of ["Calendar", "Memories", "Photo archive", "Collections", "Settings"]) {
    await index.getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(index.locator("[aria-current=page]")).toHaveText(name);
  }
});

test("the calendar finds a memory by its day", async ({ page }) => {
  await page.goto("/calendar");
  await page.getByLabel("Month", { exact: true }).selectOption("June");
  await page.getByLabel("Year").selectOption("2017");
  await page.getByRole("button", { name: "Go" }).click();
  await expect(page.getByRole("heading", { name: "June 2017", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "9 June 2017, 1 memory" }).click();
  await expect(page.getByRole("heading", { name: "9 June 2017" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Into the mountains" })).toBeVisible();

  await page.getByRole("link", { name: "Next month" }).click();
  await expect(page.getByRole("heading", { name: "July 2017", exact: true })).toBeVisible();
  await expect(page.getByLabel("Month", { exact: true })).toHaveValue("7");

  // A trip fills each of its days, and nonsense falls back to this month.
  await page.goto("/calendar?year=2022&month=10");
  await expect(page.getByRole("link", { name: /October 2022, 1 memory/ })).toHaveCount(7);
  await page.goto("/calendar?year=x&month=99&day=2017-02-31");
  await expect(page.getByRole("heading", { name: "Calendar" })).toBeVisible();
});

test("the theme follows the device until one is chosen", async ({ page }) => {
  const [day, night] = ["rgb(253, 253, 253)", "rgb(30, 30, 30)"];
  await page.emulateMedia({ colorScheme: "light" });
  expect(await background(page)).toBe(day);
  await page.emulateMedia({ colorScheme: "dark" });
  expect(await background(page)).toBe(night);

  await page.goto("/settings");
  await page.getByRole("button", { name: "Light" }).click();
  await expect(page.getByRole("button", { name: "Light" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => background(page)).toBe(day);
  await page.reload();
  expect(await background(page)).toBe(day);

  await page.emulateMedia({ colorScheme: "light" });
  await page.getByRole("button", { name: "Dark" }).click();
  await expect.poll(() => background(page)).toBe(night);
  await page.getByRole("button", { name: "Match device" }).click();
  await expect.poll(() => background(page)).toBe(day);
});

test("a memory that does not exist says so", async ({ page }) => {
  for (const id of ["not-an-id", "00000000-0000-4000-8000-00000000dead"]) {
    await page.goto(`/memories/${id}`);
    await expect(page.getByRole("heading", { name: "This page is missing" })).toBeVisible();
  }
});

test("every page fits a phone and loads without errors", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  page.on("pageerror", (error) => problems.push(error.message));

  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, path).toBe(0);
  }
  expect(problems).toEqual([]);
});

test("the profile can be corrected, and a backup saved and restored", async ({ page, person }) => {
  await person.admin.from("memories").insert({
    id: crypto.randomUUID(),
    user_id: person.id,
    title: "Kept in a backup",
    start_date: "2020-05-01",
  });
  await page.goto("/settings");
  await page.getByLabel("When were you born?").fill("2003-02-01");
  await page.getByLabel("Your name").fill("Nour B.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
  const { data } = await person.admin
    .from("profiles")
    .select("full_name, birthday")
    .eq("id", person.id);
  expect(data).toEqual([{ full_name: "Nour B.", birthday: "2003-02-01" }]);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save a backup" }).click();
  const file = await (await download).path();
  await expect(page.getByText("Saved 1 memory and 0 files.")).toBeVisible();
  await person.admin
    .from("memories")
    .update({ deleted_at: new Date().toISOString() })
    .eq("user_id", person.id);
  await page.getByLabel("Backup file").setInputFiles(file);
  await expect(page.getByText("Restored 1 memory.")).toBeVisible();
  await page.goto("/memories");
  await expect(page.getByRole("link", { name: "Kept in a backup" })).toBeVisible();
});
