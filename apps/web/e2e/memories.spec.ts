import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { expect, signIn, test } from "./person";

const PHOTO = fileURLToPath(
  new URL("../../../packages/ui/assets/photos/coast.jpg", import.meta.url),
);

/** Asked of the browser, whose time zone data can differ from Node's. */
const today = (page: Page) =>
  page.evaluate(() => {
    const now = new Date();
    const two = (value: number) => String(value).padStart(2, "0");
    return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  });
const save = (page: Page) => page.getByRole("button", { name: "Save memory" }).click();
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });

async function expectImagesLoaded(page: Page) {
  const images = page.locator("main img");
  await expect(images.first()).toBeVisible();
  await expect
    .poll(() =>
      images.evaluateAll((all) => all.every((img) => (img as HTMLImageElement).naturalWidth > 0)),
    )
    .toBe(true);
}

test("a phone adds a memory with a photograph from one screen", async ({ page, person }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("link", { name: "Add memory" }).click();
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue(await today(page));

  await save(page);
  await expect(page.getByText("Write a few words about this memory.")).toBeVisible();

  await page.getByLabel("Description").fill("Waves all afternoon.");
  await page.getByLabel("Photographs and videos").setInputFiles(PHOTO);
  await save(page);
  await expect(heading(page, "Waves all afternoon.")).toBeVisible();
  await expectImagesLoaded(page);

  const { data } = await person.admin
    .from("memories")
    .select("memory_type")
    .eq("user_id", person.id);
  expect(data).toEqual([{ memory_type: "photo" }]);

  await page.getByRole("link", { name: "Gallery" }).click();
  await expect(page.getByRole("link", { name: "Waves all afternoon." })).toBeVisible();
  await expectImagesLoaded(page);
});

test("a period with a collection, tags and approximate dates can be found and edited", async ({
  page,
  person: _,
}) => {
  await page.goto("/memories/new");
  await page.getByLabel("Title").fill("École primaire");
  await page.getByText("More details").click();
  await page
    .getByLabel("From")
    .or(page.getByLabel("Date", { exact: true }))
    .fill("2010-09-01");
  await page.getByLabel("Until").fill("2016-06-30");
  await expect(page.getByLabel("Kind of memory")).toHaveValue("period");
  await page.getByLabel("How exact is the date?").selectOption("Only the year");
  await expect(page.getByText("Shown as “2010–2016”")).toBeVisible();
  await page.getByLabel("Collection").selectOption("New collection…");
  await page.getByLabel("Name of the new collection").fill("School");
  await page.getByLabel("Tags").fill("Friends");
  await page.getByLabel("Tags").press("Enter");
  await page.getByLabel("Tags").fill("Learning,");
  await page.getByRole("radio", { name: "star" }).check({ force: true });
  await save(page);

  await expect(heading(page, "École primaire")).toBeVisible();
  await expect(page.getByText("2010–2016")).toBeVisible();
  await expect(page.getByRole("list", { name: "Tags" }).getByRole("listitem")).toHaveText([
    "Friends",
    "Learning",
  ]);

  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Description").fill("Six years with the same friends.");
  await page.getByRole("button", { name: "Remove tag Learning" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Six years with the same friends.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Learning" })).toHaveCount(0);

  await page.goto("/memories");
  await page.getByLabel("Search", { exact: true }).fill("ecole 2016");
  await page.getByLabel("Tag").selectOption("Friends");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText("1 of 1 memories.")).toBeVisible();
  await page.getByLabel("Search", { exact: true }).fill("lycée");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText("Nothing matches")).toBeVisible();
});

test("favourite, duplicate, delete and undo", async ({ page, person: _ }) => {
  await page.goto("/memories/new");
  await page.getByLabel("Title").fill("First snow");
  await page.getByLabel("Photographs and videos").setInputFiles(PHOTO);
  await save(page);
  await expect(heading(page, "First snow")).toBeVisible();
  const original = page.url();

  await page.getByRole("button", { name: "Favourite" }).click();
  await expect(page.getByRole("button", { name: "Favourite" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await page.getByRole("button", { name: "Duplicate" }).click();
  await expect(heading(page, "Edit memory")).toBeVisible();
  await page.getByLabel("Title").fill("Second snow");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(heading(page, "Second snow")).toBeVisible();
  await expectImagesLoaded(page);

  await page.goto(original);
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete memory" }).click();
  await expect(page.getByText("Memory deleted.")).toBeVisible();
  await expect(page.getByRole("link", { name: "First snow" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Second snow" })).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(heading(page, "First snow")).toBeVisible();
  await expectImagesLoaded(page);
});

test("a failed upload or lost connection can be retried without making copies", async ({
  page,
  context,
  person,
}) => {
  await page.goto("/memories/new");
  await page.getByLabel("Description").fill("Storm over the harbour.");
  await page.getByLabel("Photographs and videos").setInputFiles(PHOTO);

  await context.setOffline(true);
  await save(page);
  await expect(page.getByText("You’re offline.")).toBeVisible();
  await context.setOffline(false);

  await page.route("**/storage/v1/object/attachments/**", (route) => route.abort());
  await save(page);
  await expect(
    page.getByText("Your words are saved, but these files are not: coast.jpg"),
  ).toBeVisible();
  await page.unroute("**/storage/v1/object/attachments/**");

  await save(page);
  await expect(heading(page, "Storm over the harbour.")).toBeVisible();
  await expectImagesLoaded(page);
  const { data } = await person.admin
    .from("memories")
    .select("id, attachments(id)")
    .eq("user_id", person.id);
  expect(data).toHaveLength(1);
  expect(data?.[0]?.attachments).toHaveLength(1);
});

test("an edit made in another tab is not overwritten", async ({ page, context, person: _ }) => {
  await page.goto("/memories/new");
  await page.getByLabel("Title").fill("Shared page");
  await save(page);
  await expect(heading(page, "Shared page")).toBeVisible();
  await page.getByRole("button", { name: "Edit" }).click();
  await expect(heading(page, "Edit memory")).toBeVisible();

  const other = await context.newPage();
  await other.goto(page.url());
  await other.getByLabel("Title").fill("Changed first");
  await other.getByRole("button", { name: "Save changes" }).click();
  await expect(heading(other, "Changed first")).toBeVisible();

  await page.getByLabel("Title").fill("Changed second");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("changed somewhere else")).toBeVisible();
  await other.reload();
  await expect(heading(other, "Changed first")).toBeVisible();
});

test("files stay private, and files a browser cannot show are refused", async ({
  page,
  browser,
  person,
  newPerson,
}) => {
  await page.goto("/memories/new");
  const files = page.getByLabel("Photographs and videos");
  await files.setInputFiles([
    { name: "IMG_1.HEIC", mimeType: "image/heic", buffer: Buffer.from("x") },
    { name: "notes.pdf", mimeType: "application/pdf", buffer: Buffer.from("x") },
    { name: "coast.jpg", mimeType: "image/jpeg", buffer: await readFile(PHOTO) },
  ]);
  await expect(page.getByText("IMG_1.HEIC is a HEIC photo")).toBeVisible();
  await expect(page.getByText("notes.pdf isn’t a photo or video")).toBeVisible();
  await save(page);
  await expect(heading(page, "Photograph")).toBeVisible();
  await expectImagesLoaded(page);

  const { data } = await person.admin
    .from("attachments")
    .select("file_path")
    .eq("user_id", person.id);
  expect(data).toHaveLength(1);
  const url = `/media/${data?.[0]?.file_path}`;
  expect((await page.request.get(url)).status()).toBe(200);

  const context = await browser.newContext();
  const stranger = await context.newPage();
  await signIn(stranger, await newPerson());
  expect((await stranger.request.get(url)).status()).toBe(404);
  await context.close();
});

test("a video is stored with a still picture", async ({ page, person }) => {
  await page.goto("/memories/new");
  // Records a real short video in the browser.
  const bytes = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 180;
    const context = canvas.getContext("2d");
    const recorder = new MediaRecorder(canvas.captureStream(25), { mimeType: "video/webm" });
    const chunks: Blob[] = [];
    recorder.ondataavailable = ({ data }) => chunks.push(data);
    const stopped = new Promise((resolve) => {
      recorder.onstop = resolve;
    });
    recorder.start(100);
    // On a busy computer the first frames can come late, or not at all.
    const size = () => chunks.reduce((total, chunk) => total + chunk.size, 0);
    for (let frame = 0; frame < 300 && (frame < 15 || size() < 1000); frame++) {
      context?.fillRect((frame * 10) % 320, 0, 10, 180);
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    recorder.stop();
    await stopped;
    return [...new Uint8Array(await new Blob(chunks).arrayBuffer())];
  });
  await page.getByLabel("Photographs and videos").setInputFiles({
    name: "walk.webm",
    mimeType: "video/webm",
    buffer: Buffer.from(bytes),
  });
  await save(page);
  await expect(heading(page, "Video")).toBeVisible();
  await expect
    .poll(() => page.locator("video").evaluate((video: HTMLVideoElement) => video.readyState), {
      timeout: 15_000,
    })
    .toBeGreaterThan(0);
  const { data } = await person.admin
    .from("attachments")
    .select("preview_path")
    .eq("user_id", person.id);
  expect(data?.[0]?.preview_path).toBeTruthy();
});

test("collections can be created, renamed and deleted", async ({ page, person: _ }) => {
  await page.goto("/collections");
  await page.getByLabel("New collection").fill("Summers");
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("link", { name: /Summers/ })).toBeVisible();
  await page.getByLabel("New collection").fill("summers");
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page.getByText("You already have a collection with that name.")).toBeVisible();
  await page.getByRole("button", { name: "Rename" }).click();
  await page.getByLabel("New name").fill("Warm summers");
  await page.getByRole("button", { name: "Rename" }).click();
  await expect(page.getByRole("link", { name: /Warm summers/ })).toBeVisible();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete collection" }).click();
  await expect(page.getByRole("link", { name: /Warm summers/ })).toHaveCount(0);
});
