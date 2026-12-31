import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { createE2eRunContext } from "./e2e-run-context.mjs";

try {
  process.loadEnvFile(resolve(process.cwd(), ".env.local"));
} catch {
  // Playwright's fail-closed preflight reports missing configuration by name.
}

const env = {
  ...process.env,
  ...createE2eRunContext(process.cwd()),
};

// Next dev amends its TypeScript config. Keep those generated changes in this run's disposable directory.
const configDirectory = resolve(process.cwd(), ".test-runs", env.SAKINAH_TEST_RUN_ID);
mkdirSync(configDirectory, { recursive: true });
writeFileSync(resolve(configDirectory, "tsconfig.json"), JSON.stringify({ extends: "../../tsconfig.json" }) + "\n");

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
