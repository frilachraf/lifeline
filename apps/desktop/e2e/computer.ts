import { execSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { type Browser, expect, type Page } from "@playwright/test";
import { test as base, type Person } from "../../web/e2e/person";

const APP = fileURLToPath(new URL("../dist-test", import.meta.url));
const ORIGIN = "http://tauri.localhost";
const TYPES: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
};

type Args = Record<string, unknown>;

/** Answers the same commands as src-tauri/src, with the same promises. */
class Computer {
  readonly opened: string[] = [];
  backup: Buffer | null = null;
  private chunks: Buffer[] = [];
  private readonly db: DatabaseSync;

  constructor(
    private readonly browser: Browser,
    private readonly folder: string,
  ) {
    this.db = new DatabaseSync(path.join(folder, "lifeline.db"));
  }

  close() {
    this.db.close();
  }

  private file = (name: unknown) => path.join(this.folder, "files", String(name));

  private readonly commands: Record<string, (args: Args, body: Buffer) => unknown> = {
    db_select: ({ sql, params }) => this.db.prepare(String(sql)).all(...(params as string[])),
    db_batch: ({ statements }) => {
      this.db.exec("begin");
      try {
        for (const { sql, params } of statements as { sql: string; params: string[] }[]) {
          this.db.prepare(sql).run(...params);
        }
        this.db.exec("commit");
      } catch (error) {
        this.db.exec("rollback");
        throw error;
      }
    },
    files_folder: () => path.join(this.folder, "files"),
    file_read: ({ path }) => readFile(this.file(path)),
    file_write: async ({ path: name }, body) => {
      await mkdir(path.dirname(this.file(name)), { recursive: true });
      await writeFile(this.file(name), body);
    },
    file_copy: async ({ from, to }) => {
      await mkdir(path.dirname(this.file(to)), { recursive: true });
      await copyFile(this.file(from), this.file(to));
    },
    file_remove: ({ path }) => rm(this.file(path), { force: true }),
    file_open: ({ path }) => void this.opened.push(String(path)),
    backup_create: () => {
      this.chunks = [];
      return true;
    },
    backup_write: (_, body) => void this.chunks.push(body),
    backup_close: ({ keep }) => {
      if (keep) this.backup = Buffer.concat(this.chunks);
    },
  };

  /** Starts the app, as after a restart: only the database and the files are kept. */
  async start(): Promise<Page> {
    const context = await this.browser.newContext({
      // Edge asks before a page may reach a server on this computer, as in these tests.
      permissions: ["local-network-access"],
    });
    // The app's own files do not need a connection.
    await context.route(`${ORIGIN}/**`, async (route) => {
      const { pathname } = new URL(route.request().url());
      const name = pathname === "/" ? "/index.html" : pathname;
      await route.fulfill({
        body: await readFile(path.join(APP, name)),
        contentType: TYPES[path.extname(name)] ?? "application/octet-stream",
      });
    });
    await context.route("http://asset.localhost/**", async (route) => {
      const name = decodeURIComponent(new URL(route.request().url()).pathname.slice(1));
      const body = await readFile(name).catch(() => null);
      const contentType = TYPES[path.extname(name)];
      await route.fulfill(body ? { body, contentType } : { status: 404 });
    });
    await context.exposeFunction("hostCommand", async (name: string, args: Args, body: string) => {
      const command = this.commands[name];
      if (!command) throw new Error(`Unknown command ${name}`);
      const result = await command(args, Buffer.from(body, "base64"));
      return Buffer.isBuffer(result) ? { base64: result.toString("base64") } : { value: result };
    });
    await context.addInitScript(() => {
      const host = window as unknown as {
        hostCommand: (
          name: string,
          args: object,
          body: string,
        ) => Promise<{ value?: unknown; base64?: string }>;
        __TAURI_INTERNALS__: object;
      };
      host.__TAURI_INTERNALS__ = {
        convertFileSrc: (file: string) => `http://asset.localhost/${encodeURIComponent(file)}`,
        async invoke(name: string, args: object = {}, options?: { headers: object }) {
          let body = "";
          if (args instanceof Uint8Array) {
            for (let at = 0; at < args.length; at += 8192) {
              body += String.fromCharCode(...args.subarray(at, at + 8192));
            }
          }
          const result = await host.hostCommand(
            name,
            body ? { ...options?.headers } : args,
            btoa(body),
          );
          if (result.base64 === undefined) return result.value;
          return Uint8Array.from(atob(result.base64), (char) => char.charCodeAt(0)).buffer;
        },
      };
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => console.error("In the page:", error));
    await page.goto(ORIGIN);
    return page;
  }
}

export type { Computer };

function serverSettings() {
  const output = execSync("pnpm exec supabase status -o json", {
    cwd: fileURLToPath(new URL("../../..", import.meta.url)),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  const status = JSON.parse(output.slice(output.indexOf("{")));
  return {
    url: status.API_URL as string,
    key: (status.PUBLISHABLE_KEY ?? status.ANON_KEY) as string,
  };
}

export const test = base.extend<
  { newComputer: () => Promise<Computer> },
  { server: { url: string; key: string } }
>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires this form
  server: [async ({}, use) => use(serverSettings()), { scope: "worker" }],
  newComputer: async ({ browser }, use) => {
    const computers: { computer: Computer; folder: string }[] = [];
    await use(async () => {
      const folder = await mkdtemp(path.join(tmpdir(), "lifeline-e2e-"));
      const computer = new Computer(browser, folder);
      computers.push({ computer, folder });
      return computer;
    });
    for (const context of browser.contexts()) await context.close();
    for (const { computer, folder } of computers) {
      computer.close();
      await rm(folder, { recursive: true, force: true });
    }
  },
});

export async function signIn(page: Page, server: { url: string; key: string }, person: Person) {
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByLabel("Email").fill(person.email);
  await page.getByLabel("Password").fill(person.password);
  const address = page.getByLabel("Address");
  if (!(await address.isVisible())) await page.getByText("Server", { exact: true }).click();
  await address.fill(server.url);
  await page.getByLabel("Publishable key").fill(server.key);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export { expect };
