import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { validateTestRunConfiguration } from "../../../src/lib/db/test-target";
import { createBookingHarness } from "../../unit/booking/harness";

/** Preflights all providers without contacting them, then applies the reviewed SQL manifest locally. */
export default async function globalSetup(): Promise<void> {
  const config = validateTestRunConfiguration(process.env);
  if (process.env.SAKINAH_TEST_MODE !== "1" || process.env.SAKINAH_TEST_PREFLIGHT_PASSED !== "1") throw new Error("Test startup rejected: isolated test mode is not enabled.");
  const ledger = process.env.SAKINAH_TEST_RUN_LEDGER;
  if (!ledger) throw new Error("Test startup rejected: run ledger is missing.");
  const harness = await createBookingHarness(process.env);
  try {
    await mkdir(dirname(ledger), { recursive: true });
    await appendFile(ledger, `${JSON.stringify({ kind: "setup", appSchema: harness.appSchema, authSchema: harness.authSchema, database: "sakinah_test", port: 5433 })}\n`, "utf8");
  } catch {
    await harness.close().catch(() => {});
    throw new Error("Test startup failed: run receipt could not be recorded.");
  }
  await harness.disconnect();
}
