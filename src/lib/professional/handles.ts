import "server-only";
import { eq } from "drizzle-orm";
import type { AppDb } from "@/lib/db/types";
import { professionalHandles } from "@/lib/db/schema";

/** Called inside the same parent-locked transaction as the editor save. Unique key serializes cross-owner claims. */
export async function claimHandle(tx: AppDb, professionalId: string, handle: string | null) {
  if (!handle) return;
  await tx.insert(professionalHandles).values({ canonicalHandle: handle, professionalId }).onConflictDoNothing();
  const [owned] = await tx.select({ id: professionalHandles.professionalId }).from(professionalHandles).where(eq(professionalHandles.canonicalHandle, handle));
  if (owned?.id !== professionalId) throw new HandleConflict();
}
export class HandleConflict extends Error {}
/** Owner lookup grants no visibility: public callers must still pass readProfessional's visibility check. */
export async function handleOwner(db: AppDb, input: string): Promise<string | null> {
  if (!/^[a-z0-9._-]{3,30}$/i.test(input)) return null;
  const [row] = await db.select({ id: professionalHandles.professionalId }).from(professionalHandles).where(eq(professionalHandles.canonicalHandle, input.toLowerCase()));
  return row?.id ?? null;
}
