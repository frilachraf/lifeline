// Builds the website for the Supabase on this computer, then runs the browser
// tests on it. The tests create and delete people, so the address in .env.local,
// which is the online project, must not be used.
import { execSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const web = fileURLToPath(new URL("..", import.meta.url));
const output = execSync("pnpm exec supabase status -o json", {
  cwd: fileURLToPath(new URL("../../..", import.meta.url)),
  encoding: "utf8",
  stdio: ["ignore", "pipe", "inherit"],
});
const status = JSON.parse(output.slice(output.indexOf("{")));
// Variables that are already set win over .env.local.
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY ?? status.ANON_KEY,
};
const args = process.argv.slice(2).map((arg) => JSON.stringify(arg));
for (const command of ["next build", ["playwright test", ...args].join(" ")]) {
  const { status: code } = spawnSync(`pnpm exec ${command}`, {
    cwd: web,
    env,
    shell: true,
    stdio: "inherit",
  });
  if (code !== 0) process.exit(code ?? 1);
}
