import { and, eq, isNull, lt } from "drizzle-orm";
import { appSessions, type AppSession } from "@/lib/db/schema";
import type { AppDb } from "@/lib/db/types";
import { TOUCH_INTERVAL_MS } from "./session-policy";

/**
 * Session storage (data-model.md `app_sessions`). One row per sign-in, keyed by the Supabase session id. Every time is
 * passed in (from `now()` in clock.ts) and written explicitly, so the test clock moves these rows too.
 */

export async function createSession(db: AppDb, input: { id: string; accountId: string; keepSignedIn: boolean }, now: Date): Promise<void> {
  await db
    .insert(appSessions)
    .values({ id: input.id, accountId: input.accountId, keepSignedIn: input.keepSignedIn, createdAt: now, lastSeenAt: now })
    .onConflictDoNothing();
}

export async function findSession(db: AppDb, id: string): Promise<AppSession | null> {
  const [row] = await db.select().from(appSessions).where(eq(appSessions.id, id)).limit(1);
  return row ?? null;
}

/** Writes `last_seen_at` only when it is more than 5 minutes old. One conditional update, so a busy page writes rarely. */
export async function touchSession(db: AppDb, id: string, now: Date): Promise<void> {
  const cutoff = new Date(now.getTime() - TOUCH_INTERVAL_MS);
  await db
    .update(appSessions)
    .set({ lastSeenAt: now })
    .where(and(eq(appSessions.id, id), isNull(appSessions.revokedAt), lt(appSessions.lastSeenAt, cutoff)));
}

export async function revokeSession(db: AppDb, id: string, now: Date): Promise<void> {
  await db
    .update(appSessions)
    .set({ revokedAt: now })
    .where(and(eq(appSessions.id, id), isNull(appSessions.revokedAt)));
}

/** Revokes every open session of one account (used by the password reset story). */
export async function revokeAllForAccount(db: AppDb, accountId: string, now: Date): Promise<void> {
  await db
    .update(appSessions)
    .set({ revokedAt: now })
    .where(and(eq(appSessions.accountId, accountId), isNull(appSessions.revokedAt)));
}
