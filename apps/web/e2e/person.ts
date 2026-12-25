import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { ATTACHMENTS_BUCKET, type Database } from "@lifeline/database";
import { test as base, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

function localAdmin() {
  const output = execSync("pnpm exec supabase status -o json", {
    cwd: fileURLToPath(new URL("../../..", import.meta.url)),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  const status = JSON.parse(output.slice(output.indexOf("{")));
  // These tests create and delete people, so they must never reach a hosted project.
  if (!["127.0.0.1", "localhost"].includes(new URL(status.API_URL).hostname)) {
    throw new Error(`Refusing to run against ${status.API_URL}`);
  }
  return createClient<Database>(status.API_URL, status.SECRET_KEY ?? status.SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
}

type Admin = ReturnType<typeof localAdmin>;

export interface Person {
  id: string;
  email: string;
  password: string;
  admin: Admin;
}

export async function signIn(page: Page, { email, password }: Person) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "My timeline" })).toBeVisible();
}

/** `person` is someone new with an empty archive, already signed in on `page`. */
export const test = base.extend<
  { person: Person; newPerson: () => Promise<Person> },
  { admin: Admin }
>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires this form
  admin: [async ({}, use) => use(localAdmin()), { scope: "worker" }],
  newPerson: async ({ admin }, use) => {
    const created: Person[] = [];
    await use(async () => {
      const email = `e2e-${randomUUID()}@lifeline.test`;
      const password = randomUUID();
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: "Nour" },
      });
      if (error) throw error;
      const person = { id: data.user.id, email, password, admin };
      created.push(person);
      await admin.from("profiles").update({ birthday: "2004-03-14" }).eq("id", person.id);
      return person;
    });
    for (const { id } of created) {
      const { data } = await admin
        .from("attachments")
        .select("file_path, preview_path")
        .eq("user_id", id);
      const paths = (data ?? []).flatMap((row) => [row.file_path, row.preview_path ?? []].flat());
      if (paths.length > 0) await admin.storage.from(ATTACHMENTS_BUCKET).remove(paths);
      await admin.auth.admin.deleteUser(id);
    }
  },
  person: async ({ page, newPerson }, use) => {
    const person = await newPerson();
    await signIn(page, person);
    await use(person);
  },
});

export { expect };
