import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/integration/**/*.test.ts"],
    globalSetup: "../database/test/global-setup.ts",
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
