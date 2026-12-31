import { randomUUID } from "node:crypto";
import { resolve } from "node:path";

/** Every invocation owns its schema pair, ledger and mailbox, even if the shell has stale run values. */
export function createE2eRunContext(root) {
  const runId = randomUUID().replaceAll("-", "").slice(0, 16);
  const runDirectory = resolve(root, ".test-runs");
  return {
    SAKINAH_TEST_RUN_ID: runId,
    SAKINAH_TEST_APP_SCHEMA: `sakinah_app_${runId}`,
    SAKINAH_TEST_AUTH_SCHEMA: `sakinah_auth_${runId}`,
    SAKINAH_TEST_RUN_LEDGER: resolve(runDirectory, `${runId}.jsonl`),
    SAKINAH_TEST_MAILBOX_DIRECTORY: resolve(runDirectory, runId, "mail"),
    SAKINAH_TEST_DST_RUN: "0",
    SAKINAH_TEST_DISCOVERY_RUN: "0",
  };
}
