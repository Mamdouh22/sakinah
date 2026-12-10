import { defineConfig, devices } from "@playwright/test";

const DEV_PORT = 3000;
const PROD_PORT = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  workers: process.env.CI ? 2 : 3,
  reporter: [["list"]],
  // Deletes the e2e test accounts; does nothing when .env.local is incomplete (tests/e2e/support/accounts.ts).
  globalTeardown: "./tests/e2e/support/global-teardown.ts",
  use: { baseURL: `http://localhost:${DEV_PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], channel: process.env.PW_CHROMIUM_CHANNEL || undefined } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit-iphone", use: { ...devices["iPhone 14"] } },
  ],
  webServer: [
    {
      command: `npx next dev -p ${DEV_PORT}`,
      url: `http://localhost:${DEV_PORT}/en`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      // production-mode build, used only by the gallery gate test
      command: `npx next build && npx next start -p ${PROD_PORT}`,
      url: `http://localhost:${PROD_PORT}/robots.txt`,
      reuseExistingServer: !process.env.CI,
      timeout: 300_000,
      env: { NEXT_DIST_DIR: ".next-prod", SITE_LAUNCHED: "false" },
    },
  ],
});
