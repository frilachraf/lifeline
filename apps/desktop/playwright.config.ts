import { defineConfig } from "@playwright/test";

// Runs the real window contents in Edge, which is also what the Windows app
// uses, with a stand-in for the Rust side. Needs `pnpm db:start`.
export default defineConfig({
  testDir: "./e2e",
  testMatch: "*.spec.ts",
  fullyParallel: true,
  workers: 4,
  use: {
    channel: process.env.E2E_BROWSER ?? "msedge",
    viewport: { width: 1360, height: 820 },
    screenshot: "only-on-failure",
  },
});
