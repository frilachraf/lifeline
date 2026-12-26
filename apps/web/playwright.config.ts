import { defineConfig } from "@playwright/test";

// Run with `pnpm test:e2e`, which needs `pnpm db:start`. Uses the Edge that ships
// with Windows; set E2E_BROWSER=chrome elsewhere. Port 3100 keeps the tests off a
// development server on 3000.
const baseURL = "http://localhost:3100";

const server = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!server || !["127.0.0.1", "localhost"].includes(new URL(server).hostname)) {
  throw new Error("Run these tests with `pnpm test:e2e`, so that they stay on this computer.");
}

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
