import { defineConfig, devices } from "@playwright/test";
import { resolve } from "node:path";
import { validateTestRunConfiguration, pinTestDatabaseTarget } from "./src/lib/db/test-target";

const PROD_PORT = 3100;
const MULTI_ROLE_SPECS = ["**/auth-roles.spec.ts", "**/onboarding-review.spec.ts", "**/onboarding-responsive.spec.ts"];
// Playwright runs a dependency project in full even when a file is named on the command line. So the multi-role
// project is a dependency only for a run with no file named, or one that names a multi-role file; a run for another
// file (the day-to-day case) skips it and stays fast.
const namedFiles = process.argv.slice(2).filter((a) => !a.startsWith("-") && /[\\/]|\.spec/.test(a));
// Discovery uses a fresh isolated server without disturbing an owner's ordinary dev server on 3000.
// Worker processes re-read this config without the original file arguments; inherit the coordinator's choice.
const runsDST = namedFiles.some((file) => /booking-dst\.spec/.test(file)) || process.env.SAKINAH_TEST_DST_RUN === "1";
if (runsDST) process.env.SAKINAH_TEST_DST_RUN = "1";
if (runsDST && namedFiles.some((file) => /\.spec/.test(file) && !/booking-dst\.spec/.test(file))) throw new Error("DST requires its own exclusive app and clock.");
const runsDiscovery = runsDST || namedFiles.some((file) => /(?:discovery|booking(?:-auth)?|availability(?:-keyboard)?)\.spec/.test(file)) || process.env.SAKINAH_TEST_DISCOVERY_RUN === "1";
if (runsDiscovery) process.env.SAKINAH_TEST_DISCOVERY_RUN = "1";
const DEV_PORT = runsDiscovery ? 3005 : 3000;
const runsMultiRole = namedFiles.length === 0 || namedFiles.some((a) => a.includes("auth-roles") || a.includes("onboarding-review") || a.includes("onboarding-responsive"));
const runs005 = namedFiles.length === 0 || namedFiles.some((a) => /(?:booking|discovery|availability)/i.test(a));
const runsGallery = namedFiles.length > 0 && namedFiles.some((a) => /gallery/i.test(a));
process.env.EMAIL_TRANSPORT = "dev-file";
process.env.RESEND_API_KEY = "";
const initialTestConfig = validateTestRunConfiguration(process.env);
const runSuffix = process.env.SAKINAH_TEST_RUN_ID?.trim() ?? "";
if (!/^[a-f0-9]{16}$/.test(runSuffix)) throw new Error("Test run context rejected: parent run ID missing or invalid.");
const runDirectory = resolve(process.cwd(), ".test-runs");
const expectedLedger = resolve(runDirectory, `${runSuffix}.jsonl`);
const expectedMailbox = resolve(runDirectory, runSuffix, "mail");
if (
  process.env.SAKINAH_TEST_APP_SCHEMA !== `sakinah_app_${runSuffix}` ||
  process.env.SAKINAH_TEST_AUTH_SCHEMA !== `sakinah_auth_${runSuffix}` ||
  !process.env.SAKINAH_TEST_RUN_LEDGER || resolve(process.env.SAKINAH_TEST_RUN_LEDGER) !== expectedLedger ||
  !process.env.SAKINAH_TEST_MAILBOX_DIRECTORY || resolve(process.env.SAKINAH_TEST_MAILBOX_DIRECTORY) !== expectedMailbox
) throw new Error("Test run context rejected: parent run schema pair or paths do not match.");
process.env.SAKINAH_TEST_MODE = "1";
process.env.SAKINAH_TEST_PREFLIGHT_PASSED = "1";
const pinnedDatabase = await pinTestDatabaseTarget(initialTestConfig.database);
process.env.SAKINAH_TEST_DATABASE_URL = pinnedDatabase.url;
const testServerEnv = {
  NEXT_DIST_DIR: runsDST ? ".test-runs/dst-next" : DEV_PORT === 3005 ? ".test-runs/discovery-next" : ".next",
  SAKINAH_TEST_MODE: "1",
  SAKINAH_TEST_RUN_ID: runSuffix,
  SAKINAH_TEST_PREFLIGHT_PASSED: "1",
  SAKINAH_TEST_DATABASE_URL: process.env.SAKINAH_TEST_DATABASE_URL!,
  SAKINAH_TEST_SUPABASE_PROJECT_REF: process.env.SAKINAH_TEST_SUPABASE_PROJECT_REF!,
  SAKINAH_TEST_SUPABASE_URL: process.env.SAKINAH_TEST_SUPABASE_URL!,
  SAKINAH_TEST_SUPABASE_PUBLISHABLE_KEY: process.env.SAKINAH_TEST_SUPABASE_PUBLISHABLE_KEY!,
  SAKINAH_TEST_SUPABASE_SECRET_KEY: process.env.SAKINAH_TEST_SUPABASE_SECRET_KEY!,
  SAKINAH_TEST_RATE_LIMIT_HMAC_SECRET: process.env.SAKINAH_TEST_RATE_LIMIT_HMAC_SECRET!,
  SAKINAH_TEST_APP_SCHEMA: process.env.SAKINAH_TEST_APP_SCHEMA,
  SAKINAH_TEST_AUTH_SCHEMA: process.env.SAKINAH_TEST_AUTH_SCHEMA,
  SAKINAH_TEST_RUN_LEDGER: process.env.SAKINAH_TEST_RUN_LEDGER,
  SAKINAH_TEST_MAILBOX_DIRECTORY: process.env.SAKINAH_TEST_MAILBOX_DIRECTORY,
  APP_BASE_URL: `http://localhost:${DEV_PORT}`,
  EMAIL_TRANSPORT: "dev-file",
  RESEND_API_KEY: "",
  SITE_LAUNCHED: "false",
};
const chromiumUse ={ ...devices["Desktop Chrome"], channel: process.env.PW_CHROMIUM_CHANNEL || undefined };

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  workers: process.env.CI ? 2 : 3,
  reporter: [["list"]],
  globalSetup: "./tests/e2e/support/global-setup.ts",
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
      reuseExistingServer: false,
      timeout: 120_000,
      env: testServerEnv,
    },
    ...(runsGallery && !runs005 ? [{
      // production-mode build, used only by the gallery gate test
      command: `npx next build && npx next start -p ${PROD_PORT}`,
      url: `http://localhost:${PROD_PORT}/robots.txt`,
      reuseExistingServer: false,
      timeout: 300_000,
      env: { NEXT_DIST_DIR: ".next-prod", SITE_LAUNCHED: "false" },
    }] : []),
  ],
});
