import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";

const MAILPIT = "http://127.0.0.1:54324";

/** The path of the link in the newest email with this subject. */
async function emailLink(to: string, subject: string) {
  let html = "";
  await expect(async () => {
    const query = new URLSearchParams({ query: `to:"${to}" subject:"${subject}"` });
    const found = await (await fetch(`${MAILPIT}/api/v1/search?${query}`)).json();
    expect(found.messages.length).toBeGreaterThan(0);
    const id = found.messages[0].ID;
    html = (await (await fetch(`${MAILPIT}/api/v1/message/${id}`)).json()).HTML;
  }).toPass({ timeout: 10_000 });
  const link = /href="([^"]+)"/.exec(html)?.[1]?.replaceAll("&amp;", "&");
  // The email points at the address in supabase/config.jsonc. Follow it on the server under test.
  const { pathname, search } = new URL(link ?? "");
  return pathname + search;
}

async function openEmailLink(page: Page, to: string, subject: string) {
  const link = await emailLink(to, subject);
  await page.goto(link);
  return link;
}

/** Where Supabase's standard email would lead, which goes through Supabase first. */
async function standardLink(
  to: string,
  subject: string,
  type: "signup" | "recovery",
  next: string,
) {
  const token = new URLSearchParams((await emailLink(to, subject)).split("?")[1]).get("token_hash");
  const query = new URLSearchParams({
    token: token ?? "",
    type,
    redirect_to: `http://localhost:3000/auth/confirm?${new URLSearchParams({ next })}`,
  });
  const verify = `http://127.0.0.1:54321/auth/v1/verify?${query}`;
  const response = await fetch(verify, { redirect: "manual" });
  const { pathname, search } = new URL(response.headers.get("location") ?? "");
  return pathname + search;
}

async function signUp(page: Page, email: string, password: string) {
  await page.goto("/signup");
  await page.getByLabel("Your name").fill("Nour");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create my archive" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
}

async function signOut(page: Page) {
  await page.goto("/settings");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
}

async function signIn(page: Page, email: string, password: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("sign up, confirm, set a birthday, sign out and reset the password", async ({ page }) => {
  const email = `e2e-${randomUUID()}@lifeline.test`;
  const [first, second] = [randomUUID(), randomUUID()];

  await page.goto("/signup");
  await page.getByLabel("Your name").fill("Nour");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("short");
  await page.getByRole("button", { name: "Create my archive" }).click();
  await expect(page.getByText("Use at least 10 characters.")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue(email);

  await page.getByLabel("Password").fill(first);
  await page.getByRole("button", { name: "Create my archive" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

  const link = await openEmailLink(page, email, "Confirm your email");
  await expect(page.getByRole("heading", { name: "Hello, Nour" })).toBeVisible();

  await page.getByLabel("When were you born?").fill("2004-02-29");
  await page.getByRole("button", { name: "Start my timeline" }).click();
  await expect(page.getByRole("heading", { name: "My timeline" })).toBeVisible();
  await expect(page.getByText("The first page is still blank")).toBeVisible();
  await page.goto("/settings");
  await expect(page.getByLabel("When were you born?")).toHaveValue("2004-02-29");

  await signOut(page);
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);

  // Links work once.
  await page.goto(link);
  await expect(page.getByText("That link has expired")).toBeVisible();

  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await openEmailLink(page, email, "Reset your");
  await page.getByLabel("New password").fill(second);
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByRole("heading", { name: "My timeline" })).toBeVisible();

  await signOut(page);
  await signIn(page, email, first);
  await expect(page.getByText("That email and password don’t match.")).toBeVisible();
  await signIn(page, email, second);
  await expect(page.getByRole("heading", { name: "My timeline" })).toBeVisible();
});

test("Supabase's standard emails work too", async ({ page, browser }) => {
  const email = `e2e-${randomUUID()}@lifeline.test`;
  const [first, second] = [randomUUID(), randomUUID()];
  await signUp(page, email, first);
  await page.goto(await standardLink(email, "Confirm your email", "signup", "/"));
  await expect(page.getByRole("heading", { name: "Hello, Nour" })).toBeVisible();
  await page.context().clearCookies();

  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  const reset = await standardLink(email, "Reset your", "recovery", "/reset-password");

  const elsewhere = await browser.newPage();
  await elsewhere.goto(reset);
  await expect(elsewhere.getByText("in the browser where you asked for it")).toBeVisible();
  await elsewhere.close();

  await page.goto(reset);
  await page.getByLabel("New password").fill(second);
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByRole("heading", { name: "Hello, Nour" })).toBeVisible();
});

test("a confirmation opened in another browser asks to sign in", async ({ page, browser }) => {
  const email = `e2e-${randomUUID()}@lifeline.test`;
  const password = randomUUID();
  await signUp(page, email, password);
  const elsewhere = await browser.newPage();
  await elsewhere.goto(await standardLink(email, "Confirm your email", "signup", "/"));
  await expect(elsewhere.getByText("Your email is confirmed.")).toBeVisible();
  await signIn(elsewhere, email, password);
  await expect(elsewhere.getByRole("heading", { name: "Hello, Nour" })).toBeVisible();
  await elsewhere.close();
});

test("private pages need a session, and never redirect to another site", async ({ page }) => {
  await page.goto("/timeline?year=2004");
  await expect(page).toHaveURL("/login?next=%2Ftimeline%3Fyear%3D2004");

  await page.goto("/login?next=https://evil.example");
  await signIn(page, "demo@lifeline.test", "lifeline-demo");
  await expect(page.getByRole("heading", { name: "My timeline" })).toBeVisible();
  await expect(page).toHaveURL("/");
  // Seeded memories, read through Row Level Security.
  await expect(page.getByText("10 memories · 2004–2026")).toBeVisible();
});

test("the login page fits a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/login");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});
