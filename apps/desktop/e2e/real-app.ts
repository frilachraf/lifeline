// Drives the real Windows app, with its Rust code, next to the local Supabase:
//   node e2e/real-app.ts path/to/lifeline.exe
// The archive goes to a temporary folder. Your own is not touched.
import assert from "node:assert/strict";
import { type ChildProcess, execSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { type Browser, chromium, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const [exe] = process.argv.slice(2);
assert(exe, "Give the path of lifeline.exe");
const PORT = 9333;
const PHOTO = fileURLToPath(
  new URL("../../../packages/ui/assets/photos/coast.jpg", import.meta.url),
);

const output = execSync("pnpm exec supabase status -o json", {
  encoding: "utf8",
  stdio: ["ignore", "pipe", "ignore"],
});
const stack = JSON.parse(output.slice(output.indexOf("{")));
assert(["127.0.0.1", "localhost"].includes(new URL(stack.API_URL).hostname));
const options = { auth: { persistSession: false } };
const admin = createClient(stack.API_URL, stack.SECRET_KEY ?? stack.SERVICE_ROLE_KEY, options);

const data = mkdtempSync(join(tmpdir(), "lifeline-"));
let app: ChildProcess;
let browser: Browser;

async function start(): Promise<Page> {
  app = spawn(exe as string, {
    env: {
      ...process.env,
      LIFELINE_DATA_DIR: data,
      WEBVIEW2_USER_DATA_FOLDER: join(data, "webview"),
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}`,
    },
    stdio: "inherit",
  });
  await expect(async () => {
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`, { timeout: 2000 });
    assert(browser.contexts()[0]?.pages()[0]);
  }).toPass({ timeout: 30_000 });
  const page = browser.contexts()[0]?.pages()[0] as Page;
  page.on("console", (message) => {
    if (["error", "warning"].includes(message.type())) console.log("  window:", message.text());
  });
  page.setDefaultTimeout(15_000);
  return page;
}

async function stop() {
  await browser?.close();
  if (app?.exitCode === null) {
    const closed = new Promise((resolve) => app.once("exit", resolve));
    app.kill();
    await closed;
  }
}

const step = (name: string) => console.log("✓", name);
const loaded = (page: Page) =>
  expect
    .poll(() =>
      page
        .locator("main img")
        .evaluateAll(
          (all) => all.length > 0 && all.every((img) => (img as HTMLImageElement).naturalWidth > 0),
        ),
    )
    .toBe(true);
const goTo = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "The index" }).getByRole("link", { name }).click();
const says = (page: Page, text: string | RegExp) =>
  expect(page.getByRole("complementary").getByText(text)).toBeVisible({ timeout: 20_000 });

const email = `${randomUUID()}@lifeline.test`;
const password = randomUUID();
const made = await admin.auth.admin.createUser({ email, password, email_confirm: true });
if (made.error) throw made.error;

try {
  let page = await start();
  await page.getByLabel("When were you born?").fill("2004-03-14");
  await page.getByRole("button", { name: "Start my timeline" }).click();
  await says(page, "Only on this computer");
  step("opens without an account");

  await goTo(page, "Memories");
  await page.getByRole("link", { name: "Add memory" }).click();
  await page.getByLabel("Title").fill("On the train");
  await page.getByLabel("Photographs and videos").setInputFiles(PHOTO);
  await page.getByRole("button", { name: "Save memory" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "On the train" })).toBeVisible();
  await loaded(page);
  step("saves a memory with a photograph on the disk");
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, "memory.png") });

  await stop();
  page = await start();
  await expect(page.getByRole("button", { name: /On the train/ })).toBeVisible();
  await loaded(page);
  step("still has it after a restart");
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, "timeline.png") });

  await goTo(page, "Settings");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  if (!(await page.getByLabel("Address").isVisible())) await page.getByText("Server").click();
  await page.getByLabel("Address").fill(stack.API_URL);
  await page.getByLabel("Publishable key").fill(stack.PUBLISHABLE_KEY ?? stack.ANON_KEY);
  await page.getByRole("button", { name: "Sign in" }).click();
  await says(page, "Everything is synced");
  const { data: rows } = await admin
    .from("memories")
    .select("title, attachments(file_path, file_size)")
    .eq("user_id", made.data.user.id);
  assert.equal(rows?.length, 1);
  const [file] = rows[0]?.attachments ?? [];
  const stored = await admin.storage.from("attachments").download(file?.file_path);
  assert.equal(stored.data?.size, file?.file_size);
  step("syncs the memory and its photograph after signing in");

  await admin.from("memories").insert({
    user_id: made.data.user.id,
    title: "Written elsewhere",
    description: "",
    start_date: "2025-05-01",
  });
  await page.getByRole("button", { name: "Sync now" }).click();
  await goTo(page, "Memories");
  await expect(page.getByRole("link", { name: /Written elsewhere/ })).toBeVisible();
  step("shows what was written on another device");
  await admin.storage.from("attachments").remove([file?.file_path]);
} finally {
  await stop();
  await admin.auth.admin.deleteUser(made.data.user.id);
  console.log("In the archive's folder:", readdirSync(data).join(", "));
  // The window's own processes end a moment after the app.
  await expect(() => rmSync(data, { recursive: true, force: true })).toPass({ timeout: 15_000 });
}
