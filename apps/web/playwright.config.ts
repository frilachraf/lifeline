import { defineConfig } from "@playwright/test";

// Needs `pnpm db:start` and a production build. Uses the Edge that ships with
// Windows; set E2E_BROWSER=chrome elsewhere.
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  use: {
    baseURL: "http://localhost:3000",
    channel: process.env.E2E_BROWSER ?? "msedge",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "pnpm start",
    url: "http://localhost:3000/login",
    reuseExistingServer: true,
  },
});
