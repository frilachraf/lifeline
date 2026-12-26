import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { expect, signIn, test } from "./computer";

const PHOTO = fileURLToPath(
  new URL("../../../packages/ui/assets/photos/coast.jpg", import.meta.url),
);

const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const status = (page: Page, text: string | RegExp) =>
  expect(page.getByRole("complementary").getByText(text)).toBeVisible({ timeout: 15_000 });
const goTo = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "The index" }).getByRole("link", { name }).click();

async function start(page: Page) {
  await page.getByLabel("When were you born?").fill("2004-03-14");
  await page.getByRole("button", { name: "Start my timeline" }).click();
  await expect(heading(page, "My timeline")).toBeVisible();
}

async function add(page: Page, title: string, photo?: string) {
  await goTo(page, "Memories");
  await page.getByRole("link", { name: "Add memory" }).click();
  await page.getByLabel("Title").fill(title);
  if (photo) await page.getByLabel("Photographs and videos").setInputFiles(photo);
  await page.getByRole("button", { name: "Save memory" }).click();
  await expect(heading(page, title)).toBeVisible();
}

async function edit(page: Page, from: string, fields: Record<string, string>) {
  await goTo(page, "Memories");
  await page.getByRole("link", { name: from }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  for (const [label, value] of Object.entries(fields)) await page.getByLabel(label).fill(value);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("button", { name: "Edit" })).toBeVisible();
}

const photosLoaded = (page: Page) =>
  expect
    .poll(() =>
      page
        .locator("main img")
        .evaluateAll(
          (all) => all.length > 0 && all.every((img) => (img as HTMLImageElement).naturalWidth > 0),
        ),
    )
    .toBe(true);

test("works without an account or a connection, and after a restart", async ({ newComputer }) => {
  const computer = await newComputer();
  let page = await computer.start();
  await page.context().setOffline(true);
  await start(page);
  await status(page, "Only on this computer");
  await add(page, "On the train", PHOTO);
  await photosLoaded(page);
  await page.getByRole("link", { name: "at full size" }).click();
  await expect.poll(() => computer.opened).toHaveLength(1);

  await page.context().close();
  page = await computer.start();
  await expect(page.getByRole("button", { name: /On the train/ })).toBeVisible();
  await goTo(page, "Photo archive");
  await photosLoaded(page);

  await goTo(page, "Calendar");
  await expect(heading(page, "Calendar")).toBeVisible();
  await page.goBack();
  await expect(heading(page, "Photo archive")).toBeVisible();
});

test("two computers work offline, then agree", async ({ newComputer, newPerson, server }) => {
  const person = await newPerson();
  const first = await (await newComputer()).start();
  await start(first);
  await add(first, "Before the account", PHOTO);
  await signIn(first, server, person);
  await status(first, "Everything is synced");

  const second = await (await newComputer()).start();
  await signIn(second, server, person);
  await status(second, "Everything is synced");
  await goTo(second, "Photo archive");
  await expect(second.getByRole("link", { name: "Before the account" })).toBeVisible();
  await photosLoaded(second);

  await first.context().setOffline(true);
  await edit(first, "Before the account", { Title: "Named on the train" });
  await add(first, "Written offline");
  await status(first, /^Offline, \d+ changes waiting$/);
  await edit(second, "Before the account", { Description: "Written at home." });
  await status(second, "Everything is synced");

  await first.context().setOffline(false);
  await status(first, "Everything is synced");
  await goTo(first, "Memories");
  await first.getByRole("link", { name: "Named on the train" }).click();
  await expect(first.getByText("Written at home.")).toBeVisible();

  await goTo(second, "Settings");
  await second.getByRole("button", { name: "Sync now" }).click();
  await goTo(second, "Memories");
  await expect(second.getByRole("link", { name: "Named on the train" })).toBeVisible();
  await expect(second.getByRole("link", { name: "Written offline" })).toBeVisible();

  const { data } = await person.admin.from("memories").select("title").eq("user_id", person.id);
  expect(data?.map(({ title }) => title).sort()).toEqual(["Named on the train", "Written offline"]);
});

test("explains what is wrong with a sign-in, and signs out", async ({
  newComputer,
  newPerson,
  server,
}) => {
  const person = await newPerson();
  const page = await (await newComputer()).start();
  await start(page);
  await signIn(page, { ...server, url: "http://example.com" }, person);
  await expect(page.getByText("Enter an address that starts with https://.")).toBeVisible();
  await signIn(page, server, { ...person, password: "wrong" });
  await expect(page.getByText("That email and password don’t match.")).toBeVisible();
  await signIn(page, server, person);
  await expect(page.getByText(`Signed in as ${person.email}`)).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await status(page, "Only on this computer");
});

test("does not mix two accounts", async ({ newComputer, newPerson, server }) => {
  const [mine, other] = [await newPerson(), await newPerson()];
  const page = await (await newComputer()).start();
  await start(page);
  await add(page, "Mine");
  await signIn(page, server, mine);
  await status(page, "Everything is synced");
  await page.getByRole("button", { name: "Sign out" }).click();
  await signIn(page, server, other);
  await status(page, "Signed in to another archive");
  await page.getByRole("button", { name: "Remove from this computer" }).click();
  await page.getByRole("button", { name: "Remove archive" }).click();
  await status(page, "Everything is synced");
  await goTo(page, "Memories");
  await expect(page.getByText("Nothing here yet")).toBeVisible();
  const { data } = await other.admin.from("memories").select("id").eq("user_id", other.id);
  expect(data).toEqual([]);
});

test("saves a backup and restores it on another computer", async ({ newComputer }) => {
  const from = await newComputer();
  const page = await from.start();
  await start(page);
  await add(page, "Coast", PHOTO);
  await goTo(page, "Settings");
  await page.getByRole("button", { name: "Save a backup" }).click();
  await expect(page.getByText("Saved 1 memory and 1 file.")).toBeVisible();

  const other = await (await newComputer()).start();
  await start(other);
  await goTo(other, "Settings");
  const backup = from.backup;
  if (!backup) throw new Error("No backup");
  const file = { name: "backup.zip", mimeType: "application/zip", buffer: backup };
  await other.getByLabel("Backup file").setInputFiles(file);
  await expect(other.getByText("Restored 1 memory.")).toBeVisible();
  await other.getByLabel("Backup file").setInputFiles(file);
  await expect(other.getByText("Restored 0 memories. 1 was already here.")).toBeVisible();
  await goTo(other, "Photo archive");
  await expect(other.getByRole("link", { name: "Coast" })).toBeVisible();
  await photosLoaded(other);
});
