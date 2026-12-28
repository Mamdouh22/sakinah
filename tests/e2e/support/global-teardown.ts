import { readFile, rm } from "node:fs/promises";
import { authEnvIsComplete, deleteRunOwnedResources } from "./accounts";
import { cleanupRunSchemas } from "../../unit/booking/harness";

/**
 * Runs once after an authorised test setup and deletes only IDs and paths recorded for that run.
 */
export default async function globalTeardown(): Promise<void> {
  const ledger = process.env.SAKINAH_TEST_RUN_LEDGER;
  if (!ledger) return;
  let records: Array<Record<string, unknown>>;
  try { records = (await readFile(ledger, "utf8")).split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line) as Record<string, unknown>); }
  catch { return; } // No setup receipt means no clients, database connection or cleanup.
  const setup = records.find((record) => record.kind === "setup");
  if (!setup || typeof setup.appSchema !== "string" || typeof setup.authSchema !== "string") return;
  authEnvIsComplete();
  try {
    const count = await deleteRunOwnedResources();
    if (count > 0) console.log(`Test accounts deleted: ${count}`);
    await cleanupRunSchemas(process.env, setup.appSchema, setup.authSchema);
    await rm(ledger, { force: true });
  } catch {
    throw new Error("Test cleanup failed: run-owned cleanup did not complete.");
  }
}
