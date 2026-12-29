import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { dirname, relative, resolve } from "node:path";
import { validateTestProviderTarget } from "../../../src/lib/db/test-target";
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
  if (!/^sakinah_app_[a-f0-9]{16}$/.test(setup.appSchema) || setup.authSchema !== `sakinah_auth_${setup.appSchema.slice(-16)}`) {
    throw new Error("Test cleanup rejected: setup receipt does not name the exact run schema pair.");
  }
  const runId = setup.appSchema.slice("sakinah_app_".length);
  const expectedRunDirectory = resolve(process.cwd(), ".test-runs", runId);
  const mailbox = typeof setup.mailboxDirectory === "string" ? resolve(setup.mailboxDirectory) : "";
  if (!mailbox || relative(expectedRunDirectory, mailbox) !== "mail") {
    throw new Error("Test cleanup rejected: run mailbox is not run-scoped.");
  }
  authEnvIsComplete();
  try {
    const resources = await deleteRunOwnedResources();
    await cleanupRunSchemas(process.env, setup.appSchema, setup.authSchema);
    await rm(mailbox, { recursive: true, force: true });
    const evidence = {
      kind: "cleanup",
      outcome: "complete",
      database: "sakinah_test",
      port: 5433,
      providerProjectRef: validateTestProviderTarget(process.env).projectRef,
      ...resources,
      exactSchemaPair: true,
      mailboxRemoved: true,
    };
    const temporaryEvidence = `${ledger}.${randomUUID()}.tmp`;
    await mkdir(dirname(ledger), { recursive: true });
    await writeFile(temporaryEvidence, `${JSON.stringify(evidence)}\n`, { encoding: "utf8", flag: "wx" });
    await rename(temporaryEvidence, ledger);
    console.info(`testRunCleanup=complete providerProjectRef=${evidence.providerProjectRef} providerAccounts=${resources.providerAccounts} localStandIns=${resources.localStandIns} storageObjects=${resources.storageObjects} exactSchemaPair=true mailboxRemoved=true evidence=retained`);
  } catch {
    throw new Error("Test cleanup failed: run-owned cleanup did not complete.");
  }
}
