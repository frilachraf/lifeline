import type { Page } from "@playwright/test";
import { expect, type Person, test } from "./person";

test.use({ viewport: { width: 1440, height: 1000 } });

type Row = {
  title: string;
  memory_type?: "event" | "period" | "note" | "milestone";
  start_date: string;
  end_date?: string | null;
  date_precision?: "day" | "month" | "year";
};

async function seed(page: Page, { id, admin }: Person, rows: Row[]) {
  // The API accepts any number of rows, but not a request of any size.
  for (let index = 0; index < rows.length; index += 500) {
    const { error } = await admin.from("memories").insert(
      rows.slice(index, index + 500).map((row) => ({
        memory_type: "event" as const,
        end_date: null,
        date_precision: "day" as const,
        ...row,
        user_id: id,
      })),
    );
    if (error) throw error;
  }
  await page.goto("/");
  await expect(board(page)).toBeVisible();
}

const board = (page: Page) => page.getByRole("region", { name: "Timeline", exact: true });
const inspector = (page: Page) => page.getByRole("complementary", { name: "Inspector" });
const card = (page: Page, name: string | RegExp) => board(page).getByRole("button", { name });

async function dates({ id, admin }: Person, title: string) {
  const { data } = await admin
    .from("memories")
    .select("start_date, end_date")
    .eq("user_id", id)
    .eq("title", title)
    .single();
  return data;
}

async function dragBy(page: Page, from: { x: number; y: number }, dx: number) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx / 2, from.y, { steps: 5 });
  await page.mouse.move(from.x + dx, from.y, { steps: 5 });
  await page.mouse.up();
}

async function centre(page: Page, name: string | RegExp) {
  const box = await card(page, name).boundingBox();
  if (!box) throw new Error("Not on screen");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
}

const isInView = (page: Page, text: string) =>
  board(page).evaluate((element, text) => {
    const view = element.getBoundingClientRect();
    return [...element.querySelectorAll("span")].some((span) => {
      const box = span.getBoundingClientRect();
      return span.textContent === text && box.left > view.left && box.right < view.right;
    });
  }, text);

test("opens at today, zooms from years to days, and jumps to a year", async ({ page, person }) => {
  await seed(page, person, [{ title: "First snow", start_date: "2012-01-14" }]);
  await expect.poll(() => isInView(page, "today")).toBe(true);
  await expect(board(page).getByText("Jun", { exact: true })).toHaveCount(0);

  const zoomIn = page.getByRole("button", { name: "Zoom in" });
  for (let step = 0; step < 4; step++) await zoomIn.click();
  await expect(board(page).getByText("Jun", { exact: true }).first()).toBeAttached();
  for (let step = 0; step < 7; step++) await zoomIn.click();
  await expect(board(page).getByText("15", { exact: true }).first()).toBeAttached();

  await page.getByRole("button", { name: "Reset zoom" }).click();
  await page.getByLabel("Go to year").selectOption("2012");
  await expect.poll(() => isInView(page, "2012")).toBe(true);
  await expect(card(page, /First snow/)).toBeInViewport();
  await page.getByRole("button", { name: "Today" }).click();
  await expect.poll(() => isInView(page, "today")).toBe(true);
});

test("the wheel moves along, and Ctrl with the wheel zooms where the pointer is", async ({
  page,
  person,
}) => {
  await seed(page, person, [{ title: "Here", start_date: "2025-06-01" }]);
  const at = await centre(page, /Here/);
  await page.mouse.move(at.x, at.y);
  await page.keyboard.down("Control");
  for (let step = 0; step < 6; step++) await page.mouse.wheel(0, -100);
  await page.keyboard.up("Control");
  await expect
    .poll(async () => page.getByRole("button", { name: "Reset zoom" }).textContent())
    .not.toBe("100%");
  await expect.poll(async () => Math.abs((await centre(page, /Here/)).x - at.x)).toBeLessThan(4);

  const before = await board(page).evaluate((element) => element.scrollLeft);
  await page.mouse.wheel(0, -300);
  await expect
    .poll(() => board(page).evaluate((element) => element.scrollLeft))
    .toBeLessThan(before);
});

test("dragging a card changes its date, survives a reload, and can be undone", async ({
  page,
  person,
}) => {
  await seed(page, person, [{ title: "Move me", start_date: "2024-06-01" }]);
  const from = await centre(page, /Move me/);
  await dragBy(page, from, -146); // about a year at 100%
  await expect(page.getByText("“Move me” is now")).toBeVisible();
  await expect(inspector(page)).toHaveCount(0);
  await expect
    .poll(async () => (await dates(person, "Move me"))?.start_date)
    .toMatch(/^2023-0[56]/);

  await page.reload();
  await expect
    .poll(async () => Math.abs((await centre(page, /Move me/)).x - (from.x - 146)))
    .toBeLessThan(6);

  await dragBy(page, await centre(page, /Move me/), 60);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect
    .poll(async () => (await dates(person, "Move me"))?.start_date)
    .toMatch(/^2023-0[56]/);
});

test("Escape stops a drag, and a failed save puts the card back", async ({ page, person }) => {
  await seed(page, person, [{ title: "Stay", start_date: "2024-06-01" }]);
  const from = await centre(page, /Stay/);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x - 100, from.y, { steps: 5 });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  expect((await centre(page, /Stay/)).x).toBeCloseTo(from.x, 0);

  await page.route("**/rest/v1/memories*", (route) =>
    route.request().method() === "PATCH" ? route.abort() : route.continue(),
  );
  await dragBy(page, from, -100);
  await expect(page.getByText("We couldn’t save that.")).toBeVisible();
  await expect.poll(async () => Math.abs((await centre(page, /Stay/)).x - from.x)).toBeLessThan(2);
  expect((await dates(person, "Stay"))?.start_date).toBe("2024-06-01");
});

test("periods are bars that can be moved and resized", async ({ page, person }) => {
  await seed(page, person, [
    {
      title: "University",
      memory_type: "period",
      start_date: "2022-09-01",
      end_date: "2024-06-30",
    },
    { title: "Living here", memory_type: "period", start_date: "2023-01-01" },
  ]);
  const [first, second] = [await centre(page, /University/), await centre(page, /Living here/)];
  expect(first.box.width).toBeCloseTo(669 * 0.4, 0);
  expect(second.box.y).toBeGreaterThan(first.box.y);

  await dragBy(page, { x: first.box.x + first.box.width - 4, y: first.y }, 73);
  // 73 px is about half a year at 100%.
  await expect
    .poll(async () => (await dates(person, "University"))?.end_date)
    .toMatch(/^202(4-12|5-01)/);
  const resized = await dates(person, "University");
  expect(resized?.start_date).toBe("2022-09-01");

  const again = await centre(page, /University/);
  await dragBy(page, { x: again.box.x + 5, y: again.y }, -40);
  await expect
    .poll(async () => (await dates(person, "University"))?.start_date)
    .toMatch(/^2022-0[56]/);
  expect((await dates(person, "University"))?.end_date).toBe(resized?.end_date);
});

test("the keyboard opens and moves memories", async ({ page, person }) => {
  await seed(page, person, [
    { title: "By key", start_date: "2025-03-10" },
    { title: "Whole year", start_date: "2020-01-01", date_precision: "year" },
  ]);
  await card(page, /By key/).focus();
  await page.keyboard.press("Alt+ArrowRight");
  await expect(page.getByText("“By key” is now 11 March 2025.")).toBeVisible();
  await card(page, /Whole year/).focus();
  await page.keyboard.press("Alt+ArrowLeft");
  await expect.poll(async () => (await dates(person, "Whole year"))?.start_date).toBe("2019-01-01");

  await card(page, /By key/).focus();
  await page.keyboard.press("Enter");
  await expect(inspector(page).getByRole("heading", { name: "By key" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(inspector(page)).toHaveCount(0);
});

test("the inspector edits, deletes and restores without leaving the board", async ({
  page,
  person,
}) => {
  await seed(page, person, [{ title: "Old name", start_date: "2025-03-10" }]);
  await card(page, /Old name/).click();
  await inspector(page).getByRole("button", { name: "Edit" }).click();
  await inspector(page).getByLabel("Title").fill("New name");
  await inspector(page).getByRole("button", { name: "Save changes" }).click();
  await expect(card(page, /New name/)).toBeVisible();

  await inspector(page).getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete memory" }).click();
  await expect(card(page, /New name/)).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(card(page, /New name/)).toBeVisible();
});

test("tools and files can be dropped on a date", async ({ page, person }) => {
  await seed(page, person, [{ title: "Already here", start_date: "2025-03-10" }]);
  await page.getByRole("button", { name: "Add note" }).dragTo(board(page), {
    targetPosition: { x: 300, y: 400 },
  });
  await expect(inspector(page).getByLabel("Kind of memory")).toHaveValue("note");
  const date = await inspector(page).getByLabel("Date", { exact: true }).inputValue();
  expect(date).toMatch(/^202[0-4]-/);
  await inspector(page).getByLabel("Title").fill("Dropped note");
  await inspector(page).getByRole("button", { name: "Save memory" }).click();
  await expect(card(page, /Dropped note/)).toBeVisible();
  expect((await dates(person, "Dropped note"))?.start_date).toBe(date);

  await board(page).evaluate((element) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(["x"], "beach.png", { type: "image/png" }));
    const box = element.getBoundingClientRect();
    const init = {
      dataTransfer: transfer,
      clientX: box.left + 200,
      clientY: box.top + 300,
      bubbles: true,
      cancelable: true,
    };
    element.dispatchEvent(new DragEvent("dragover", init));
    setTimeout(() => element.dispatchEvent(new DragEvent("drop", init)), 50);
  });
  await expect(inspector(page).getByAltText("beach.png")).toBeVisible();
  await expect(inspector(page).getByLabel("Kind of memory")).toHaveValue("photo");
});

test("memories on one day are stacked, and each can be opened", async ({ page, person }) => {
  await seed(
    page,
    person,
    Array.from({ length: 8 }, (_, index) => ({
      title: `Same day ${index}`,
      start_date: "2025-05-05",
    })),
  );
  await board(page)
    .getByRole("button", { name: /more around/ })
    .click();
  await inspector(page)
    .getByRole("button", { name: /Same day 7/ })
    .click();
  await expect(inspector(page).getByRole("heading", { name: "Same day 7" })).toBeVisible();
});

test("the sidebar and search filter the board", async ({ page, person }) => {
  await seed(page, person, [
    { title: "Rainy walk", start_date: "2025-03-10" },
    { title: "Birthday", start_date: "2010-03-14", memory_type: "milestone" },
  ]);
  await page.getByLabel("Search the timeline").fill("rainy");
  await expect(page.getByText("1 of 2 memories.")).toBeVisible();
  await page.getByRole("button", { name: "Show all" }).click();
  await page.getByRole("region", { name: "years" }).getByRole("button", { name: /2010/ }).click();
  await expect(card(page, /Birthday/)).toBeInViewport();
});

test("five thousand memories stay quick", async ({ page, person }) => {
  const rows = Array.from({ length: 5000 }, (_, index) => ({
    title: `Memory ${index}`,
    memory_type: index % 50 === 0 ? ("period" as const) : ("event" as const),
    start_date: new Date(Date.UTC(2004, 0, 1 + ((index * 37) % 8300))).toISOString().slice(0, 10),
    end_date: index % 50 === 0 ? "2026-12-01" : null,
  }));
  await seed(page, person, rows);
  await expect(page.getByText("5000 memories")).toBeVisible();
  expect(await board(page).getByRole("button").count()).toBeLessThan(250);
  // The slowest frame while scrolling through the years and zooming.
  const slowest = await board(page).evaluate(async (element) => {
    let worst = 0;
    let last = performance.now();
    const frame = () => new Promise<number>(requestAnimationFrame);
    for (let step = 0; step < 60; step++) {
      element.scrollLeft -= 120;
      const now = await frame();
      if (step > 2) worst = Math.max(worst, now - last);
      last = now;
    }
    return worst;
  });
  console.log(`slowest frame: ${Math.round(slowest)} ms`);
  expect(slowest).toBeLessThan(250);
});

test("a phone has its own vertical timeline", async ({ page, person }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await person.admin.from("memories").insert(
    Array.from({ length: 150 }, (_, index) => ({
      user_id: person.id,
      title: `Memory ${index}`,
      memory_type: "event" as const,
      start_date: new Date(Date.UTC(2026, 5, 1 - index * 20)).toISOString().slice(0, 10),
    })),
  );
  await page.goto("/");
  await expect(board(page)).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText("2026");
  await expect(page.getByRole("heading", { level: 3 }).first()).toHaveText("June");
  await expect(page.getByRole("link", { name: /Memory 149/ })).toHaveCount(0);
  await expect(async () => {
    await page.mouse.wheel(0, 20_000);
    await expect(page.getByRole("link", { name: /Memory 149/ })).toBeVisible({ timeout: 300 });
  }).toPass();
  await page.getByRole("link", { name: /Memory 149/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Memory 149" })).toBeVisible();
});
