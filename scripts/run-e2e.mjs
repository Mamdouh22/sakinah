import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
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
