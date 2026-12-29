import type { AppDb } from "@/lib/db/types";
import { sql } from "drizzle-orm";

/** Runs a write under the per-professional gate used by every booking/availability protection writer. */
export async function withProfessionalWriteLock<T>(
  db: AppDb,
  professionalId: string,
  write: (tx: AppDb) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    // Keep this as a distinct statement before any protected-state read.
    const locked = await tx.execute(sql`SELECT id FROM profiles WHERE id = ${professionalId} FOR NO KEY UPDATE`);
    if (locked.length === 0) throw new Error("Professional write refused: parent profile is missing.");
    return write(tx as unknown as AppDb);
  }, { isolationLevel: "read committed" });
}
