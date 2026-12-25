import { defineConfig } from "@playwright/test";

// Needs `pnpm db:start` and a production build. Uses the Edge that ships with
// Windows; set E2E_BROWSER=chrome elsewhere. Port 3100 keeps the tests off a
// development server on 3000.
const baseURL = "http://localhost:3100";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  // More browsers than this at once make video decoding too slow to test.
  workers: 6,
  use: {
    baseURL,
    channel: process.env.E2E_BROWSER ?? "msedge",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "pnpm start --port 3100",
    url: `${baseURL}/login`,
  },
});
