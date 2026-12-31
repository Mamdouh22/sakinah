import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { validateTestRunConfiguration } from "../../../src/lib/db/test-target";
import { createBookingHarness, REVIEWED_APP_TABLES } from "../../unit/booking/harness";

/** Preflights all providers without contacting them, then applies the reviewed SQL manifest locally. */
export default async function globalSetup(): Promise<void> {
  validateTestRunConfiguration(process.env);
  if (process.env.SAKINAH_TEST_MODE !== "1" || process.env.SAKINAH_TEST_PREFLIGHT_PASSED !== "1") throw new Error("Test startup rejected: isolated test mode is not enabled.");
  const runId = process.env.SAKINAH_TEST_RUN_ID?.trim() ?? "";
  const expectedAppSchema = `sakinah_app_${runId}`;
  const expectedAuthSchema = `sakinah_auth_${runId}`;
  if (!/^[a-f0-9]{16}$/.test(runId) || process.env.SAKINAH_TEST_APP_SCHEMA !== expectedAppSchema || process.env.SAKINAH_TEST_AUTH_SCHEMA !== expectedAuthSchema) {
    throw new Error("Test startup rejected: parent run schema pair is missing or inconsistent.");
  }
  const ledger = process.env.SAKINAH_TEST_RUN_LEDGER;
  if (!ledger) throw new Error("Test startup rejected: run ledger is missing.");
  const harness = await createBookingHarness(process.env);
  if (harness.appSchema !== expectedAppSchema || harness.authSchema !== expectedAuthSchema) {
    await harness.close().catch(() => {});
    throw new Error("Test startup rejected: harness schema pair differs from the parent run context.");
  }
  try {
    await mkdir(dirname(ledger), { recursive: true });
    await appendFile(ledger, `${JSON.stringify({ kind: "setup", appSchema: harness.appSchema, authSchema: harness.authSchema, mailboxDirectory: process.env.SAKINAH_TEST_MAILBOX_DIRECTORY, database: "sakinah_test", port: 5433, migrationIndices: harness.verification.migrationIndices, registeredTables: REVIEWED_APP_TABLES })}\n`, "utf8");
  } catch {
    await harness.close().catch(() => {});
    throw new Error("Test startup failed: run receipt could not be recorded.");
  }
  await harness.disconnect();
}
