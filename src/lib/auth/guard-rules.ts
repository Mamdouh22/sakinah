import { eq } from "drizzle-orm";
import { profiles } from "@/lib/db/schema";
import type { AppDb } from "@/lib/db/types";
import type { Locale } from "@/i18n/routing";
import { landingPathFor } from "./landing";
import type { Role } from "./roles";
import { isSessionValid } from "./session-policy";
import { findSession, revokeSession, touchSession } from "./sessions";

/**
 * The decisions behind the guards (contracts/routes-and-guards.md, "Guard"). No Next.js and no Supabase in this file,
 * so the matrix of roles and areas and the session rules are tested directly (tests/unit/auth/guards.test.ts).
 */

export type CurrentAccount = { id: string; fullName: string; role: Role; sessionId: string };

/** `signedOut`: nobody. `expired`: a login that failed our session rules (already revoked). `ok`: a live session. */
export type AccountState = { kind: "signedOut" } | { kind: "expired" } | { kind: "ok"; account: CurrentAccount };

/** The login Supabase has verified for this request, or null. */
export type VerifiedLogin = { userId: string; sessionId: string } | null;

/**
 * Loads the profile and the session row, applies the rules, revokes on failure and records activity on success.
 * A verified Supabase login with no row of ours (or a row of another account) is not a session of this product.
 */
export async function resolveAccount(db: AppDb, now: Date, login: VerifiedLogin): Promise<AccountState> {
  if (!login) return { kind: "signedOut" };

  const [profile] = await db
    .select({ id: profiles.id, fullName: profiles.fullName, role: profiles.role })
    .from(profiles)
    .where(eq(profiles.id, login.userId))
    .limit(1);
  const session = await findSession(db, login.sessionId);

  if (!profile || !session || session.accountId !== profile.id) {
    // Only the person's own row is ever revoked here, never a row that belongs to another account.
    if (session && session.accountId === login.userId) await revokeSession(db, session.id, now);
    return { kind: "expired" };
  }
  if (!isSessionValid({ role: profile.role, keepSignedIn: session.keepSignedIn, createdAt: session.createdAt, lastSeenAt: session.lastSeenAt, revokedAt: session.revokedAt }, now)) {
    await revokeSession(db, session.id, now);
    return { kind: "expired" };
  }
  await touchSession(db, session.id, now);
  return { kind: "ok", account: { id: profile.id, fullName: profile.fullName, role: profile.role, sessionId: session.id } };
}

/** Arabic has no prefix, English is `/en` (the foundation locale-prefix rule). */
export function withLocalePrefix(path: string, locale: Locale): string {
  if (locale !== "en") return path;
  if (path === "/en" || path.startsWith("/en/")) return path;
  return path === "/" ? "/en" : `/en${path}`;
}

export type AccessDecision =
  | { action: "allow"; account: CurrentAccount }
  | { action: "redirect"; pathname: string; query?: Record<string, string> };

/**
 * `path` is the path being opened, without the locale prefix (for example `/client/history`).
 *  - nobody signed in: to sign-in, remembering the path as `next`
 *  - session failed its rules: the same, with the `sessionExpired` notice
 *  - signed in with another role: to that person's own landing path (no error page naming the other area)
 */
export function decideAccess(state: AccountState, allowed: readonly Role[], path: string, locale: Locale): AccessDecision {
  const next = withLocalePrefix(path, locale);
  if (state.kind === "signedOut") return { action: "redirect", pathname: "/sign-in", query: { next } };
  if (state.kind === "expired") return { action: "redirect", pathname: "/sign-in", query: { notice: "sessionExpired", next } };
  if (!allowed.includes(state.account.role)) return { action: "redirect", pathname: landingPathFor(state.account.role) };
  return { action: "allow", account: state.account };
}
