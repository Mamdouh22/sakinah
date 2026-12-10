import { authEnvIsComplete, deleteAllTestAccounts } from "./accounts";

/**
 * Runs once after all e2e tests: deletes every test account (emails like e2e-*@example.test).
 * Does nothing when .env.local is incomplete, so e2e runs that do not touch auth are unaffected.
 * Never fails the run: a problem is reported as a warning without any address or key.
 */
export default async function globalTeardown(): Promise<void> {
  if (!authEnvIsComplete()) return;
  try {
    const count = await deleteAllTestAccounts();
    if (count > 0) console.log(`Test accounts deleted: ${count}`);
  } catch (error) {
    console.warn(`Could not delete the test accounts: ${error instanceof Error ? error.message : "unknown error"}`);
  }
}
