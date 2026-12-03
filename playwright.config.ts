import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "mvp.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL: "http://localhost:3010",
    trace: "on-first-retry",
  },
  webServer: {
    command: "npm run dev:preview",
    url: "http://localhost:3010",
    reuseExistingServer: !process.env.CI,
  },
  // Browser interactions are checked manually on mobile and desktop. These tests use HTTP + SQL.
  projects: [{ name: "backend" }],
});
