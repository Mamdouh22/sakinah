import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

try {
  process.loadEnvFile(resolve(process.cwd(), ".env.local"));
} catch {
  // Playwright's fail-closed preflight reports missing configuration by name.
}

const runId = randomUUID().replaceAll("-", "").slice(0, 16);
const runDirectory = resolve(process.cwd(), ".test-runs");
const env = {
  ...process.env,
  SAKINAH_TEST_RUN_ID: runId,
  SAKINAH_TEST_APP_SCHEMA: `sakinah_app_${runId}`,
  SAKINAH_TEST_AUTH_SCHEMA: `sakinah_auth_${runId}`,
  SAKINAH_TEST_RUN_LEDGER: resolve(runDirectory, `${runId}.jsonl`),
  SAKINAH_TEST_MAILBOX_DIRECTORY: resolve(runDirectory, runId, "mail"),
};

const result = spawnSync(process.execPath, [resolve(process.cwd(), "node_modules/playwright/cli.js"), "test", ...process.argv.slice(2)], {
  cwd: process.cwd(),
  env,
  stdio: "inherit",
});

if (result.error) {
  process.stderr.write("Playwright test runner could not start.\n");
  process.exitCode = 1;
} else {
  process.exitCode = result.status ?? 1;
}
