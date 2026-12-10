import type { Role } from "./roles";

/**
 * The session rules (contracts/rate-limits-and-sessions.md, "Sessions"; research R-07). Pure: the clock is passed in
 * (callers pass `now()` from clock.ts). This file is the only place the numbers live.
 *
 *  - Client or professional, "Stay signed in" NOT ticked: ends after 12 hours without activity (the browser cookie
 *    also has no expiry, so closing the browser ends it too, but that part is the cookie, not this function).
 *  - Client or professional, ticked: ends 30 days after sign-in.
 *  - Admin: ends after 8 hours without activity. The tick box is ignored.
 *  - Any role: a revoked row is never valid.
 */
const HOUR = 60 * 60 * 1000;

export const IDLE_LIMIT_MS = { standard: 12 * HOUR, admin: 8 * HOUR } as const;
export const KEEP_SIGNED_IN_LIMIT_MS = 30 * 24 * HOUR;
/** `last_seen_at` is written at most this often, so idle timing is accurate to 5 minutes (R-07, "Cost"). */
export const TOUCH_INTERVAL_MS = 5 * 60 * 1000;

export type SessionFacts = {
  role: Role;
  keepSignedIn: boolean;
  createdAt: Date;
  lastSeenAt: Date;
  revokedAt: Date | null;
};

/** A limit is reached at the exact moment it is due: one second before is valid, the moment itself and later are not. */
export function isSessionValid(facts: SessionFacts, now: Date): boolean {
  if (facts.revokedAt !== null) return false;
  const at = now.getTime();
  if (facts.role === "admin") return at - facts.lastSeenAt.getTime() < IDLE_LIMIT_MS.admin;
  if (facts.keepSignedIn) return at - facts.createdAt.getTime() < KEEP_SIGNED_IN_LIMIT_MS;
  return at - facts.lastSeenAt.getTime() < IDLE_LIMIT_MS.standard;
}
