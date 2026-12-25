import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    supabase: { url: string; publishableKey: string; secretKey: string };
  }
}

/** Reads the address and keys of the local stack, so no key is ever written to a file. */
export default function setup(project: TestProject) {
  let status: Record<string, string>;
  try {
    const output = execSync("pnpm exec supabase status -o json", {
      cwd: fileURLToPath(new URL("../../..", import.meta.url)),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    status = JSON.parse(output.slice(output.indexOf("{")));
  } catch {
    throw new Error("Local Supabase is not running. Start it with: pnpm db:start");
  }
  const url = status.API_URL ?? "";
  // These tests create and delete users, so they must never reach a hosted project.
  if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
    throw new Error(`Refusing to run against ${url}`);
  }
  project.provide("supabase", {
    url,
    publishableKey: status.PUBLISHABLE_KEY ?? status.ANON_KEY ?? "",
    secretKey: status.SECRET_KEY ?? status.SERVICE_ROLE_KEY ?? "",
  });
}
