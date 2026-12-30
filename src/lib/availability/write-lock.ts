import type { AppDb } from "@/lib/db/types";
import { sql } from "drizzle-orm";

/** Internal deterministic test seams, never forwarded by actions. Refused outside the test runner. */
export type WriteProbe = (stage: "afterLock" | "afterRead" | "beforeWrite" | "afterBookingWrite" | "afterSlotWrite" | "afterAttemptWrite", tx: AppDb) => Promise<void>;

/** Runs a write under the per-professional gate used by every booking/availability protection writer. */
export async function withProfessionalWriteLock<T>(
  db: AppDb,
  professionalId: string,
  write: (tx: AppDb) => Promise<T>,
  probe?: WriteProbe,
): Promise<T> {
  if (probe && process.env.NODE_ENV !== "test") throw new Error("Write probes are test-only.");
  return db.transaction(async (tx) => {
    // Keep this as a distinct statement before any protected-state read.
    const locked = await tx.execute(sql`SELECT id FROM profiles WHERE id = ${professionalId} FOR NO KEY UPDATE`) as { id: string }[];
    if (locked.length === 0) throw new Error("Professional write refused: parent profile is missing.");
    await probe?.("afterLock", tx as unknown as AppDb);
    return write(tx as unknown as AppDb);
  }, { isolationLevel: "read committed" });
}
