import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60000,
  retries: 1,
  use: {
    baseURL: process.env.WEB_URL ?? "http://localhost:3020",
    trace: "on-first-retry",
  },
});
