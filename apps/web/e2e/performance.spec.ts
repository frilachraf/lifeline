import { expect, test } from "./person";

// Limits are loose, because computers differ. They catch work that grows with the archive.
const COUNT = 5000;

test(`an archive of ${COUNT} memories stays quick`, async ({ page, person }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  for (let start = 0; start < COUNT; start += 1000) {
    const { error } = await person.admin.from("memories").insert(
      Array.from({ length: 1000 }, (_, index) => {
        const day = new Date(Date.UTC(2005, 0, 1 + Math.floor((start + index) * 1.5)));
        return {
          user_id: person.id,
          title: `Memory ${start + index}`,
          description: "Something worth keeping. ".repeat(4),
          start_date: day.toISOString().slice(0, 10),
        };
      }),
    );
    if (error) throw error;
  }
  const took: Record<string, number> = {};
  const time = async (name: string, action: () => Promise<unknown>) => {
    const start = Date.now();
    await action();
    took[name] = Date.now() - start;
  };

  const board = page.getByRole("region", { name: "Timeline", exact: true });
  await time("open", async () => {
    await page.goto("/");
    await expect(board.getByRole("button", { name: /Memory/ }).first()).toBeVisible();
  });
  // How long the slowest frames take while the board moves.
  const frames = await board.evaluate(async (element) => {
    const times: number[] = [];
    let last = performance.now();
    for (let step = 0; step < 90; step++) {
      element.scrollLeft -= 120;
      await new Promise(requestAnimationFrame);
      times.push(performance.now() - last);
      last = performance.now();
    }
    return times.sort((a, b) => a - b);
  });
  took["frame, 95th percentile"] = Math.round(frames[Math.floor(frames.length * 0.95)] ?? 0);
  await time("zoom", async () => {
    await page.getByRole("button", { name: "Zoom in" }).click();
    await page.evaluate(() => new Promise(requestAnimationFrame));
  });
  await time("list", async () => {
    await page.goto("/memories");
    await expect(page.getByRole("link", { name: /Memory/ }).first()).toBeVisible();
  });
  await time("calendar", async () => {
    await page.goto("/calendar");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await time("phone", async () => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: /Memory/ }).first()).toBeVisible();
  });
  const elements = await page.evaluate(() => document.querySelectorAll("*").length);
  console.log({ ...took, elements });

  for (const name of ["open", "list", "calendar", "phone"]) {
    expect(took[name], name).toBeLessThan(8000);
  }
  expect(took["frame, 95th percentile"]).toBeLessThan(100);
  expect(took.zoom).toBeLessThan(1500);
  expect(elements).toBeLessThan(6000);
});
