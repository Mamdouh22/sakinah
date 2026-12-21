import { defineConfig, devices } from "@playwright/test";

const DEV_PORT = 3000;
const PROD_PORT = 3100;
const MULTI_ROLE_SPECS = ["**/auth-roles.spec.ts", "**/onboarding-review.spec.ts", "**/onboarding-responsive.spec.ts"];
// Playwright runs a dependency project in full even when a file is named on the command line. So the multi-role
// project is a dependency only for a run with no file named, or one that names a multi-role file; a run for another
// file (the day-to-day case) skips it and stays fast.
const namedFiles = process.argv.slice(2).filter((a) => !a.startsWith("-") && /[\\/]|\.spec/.test(a));
const runsMultiRole = namedFiles.length === 0 || namedFiles.some((a) => a.includes("auth-roles") || a.includes("onboarding-review") || a.includes("onboarding-responsive"));
const chromiumUse ={ ...devices["Desktop Chrome"], channel: process.env.PW_CHROMIUM_CHANNEL || undefined };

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
    // Specs that sign in as several roles back to back. On a loaded machine, running them beside other specs makes
    // the dev server answer in 20 to 35 s (specs/002-accounts-sign-in/research.md, R-18). Playwright cannot set
    // `workers` per project, so this project runs first and alone (the chromium project depends on it), with its
    // tests in order in one worker. Add a file to MULTI_ROLE_SPECS when it signs in as more than one role.
    { name: "chromium-multi-role", testMatch: MULTI_ROLE_SPECS, fullyParallel: false, use: chromiumUse },
    { name: "chromium", testIgnore: MULTI_ROLE_SPECS, dependencies: runsMultiRole ? ["chromium-multi-role"] : [], use: chromiumUse },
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
