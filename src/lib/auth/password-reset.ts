import { isLocale, type Locale } from "@/i18n/routing";
import { findProfileByEmail, findProfileById, findProfileByMobile } from "@/lib/auth/accounts";
import type { AppDb } from "@/lib/db/types";
import { identifierKey, originKey } from "@/lib/rate-limit/keys";
import { CLEARED_BY_RESET } from "@/lib/rate-limit/policy";
import { checkBuckets, clearCounters, recordEvent } from "@/lib/rate-limit/store";
import { passwordConfirm, validate, type ErrorCode } from "@/lib/validation";
import { revokeAllForAccount } from "./sessions";
import { consumeToken, isTokenUsable, issueToken } from "./tokens";

/**
 * Password reset (T069, contracts/auth-actions.md `requestPasswordReset`, `checkResetToken`, `completePasswordReset`,
 * research R-05, R-07, R-14). The cores take Supabase, the mailer and the clock as arguments so the unit tests can fake
 * them. The reset link goes to the account's registered email only, never to a mobile number.
 */

export type ResetAuth = {
  /** Sets the new password and marks the email confirmed in one call (FR-026). Returns false when Supabase refuses. */
  setPasswordAndConfirm(id: string, password: string): Promise<boolean>;
  /** Belt and braces (R-07 c): removes the account's remaining login sessions at Supabase. Never throws. */
  endAllSessions(id: string): Promise<void>;
};

export type ResetDeps = {
  db: AppDb;
  hmacSecret: string;
  now: () => Date;
  /** The caller's address, from the host's trusted forwarding header. */
  originAddress: string;
  auth: ResetAuth;
  /** Sends the reset email after the response. Never awaited by the core. */
  queueReset(message: { to: string; token: string; locale: Locale }): void;
  /** Sends the "password changed" notice after the response. Never awaited by the core. */
  queueChanged(message: { to: string; locale: Locale }): void;
};

export type RequestResetResult =
  | { ok: true }
  | { ok: false; code: "invalid"; fieldErrors: { identifier: ErrorCode } }
  | { ok: false; code: "auth.cooldown" }
  | { ok: false; code: "auth.paused"; retryInMinutes: number };

const text = (value: unknown) => (typeof value === "string" ? value : "");

/**
 * Asks for a reset link. The answer is the same for any input that passes validation. The limits are checked and
 * counted from the typed text alone, before any lookup, so a known and an unknown identifier make the same calls to
 * the limiter. The email is queued only when an account matches. The 600 ms floor is applied by the caller.
 */
export async function requestPasswordResetCore(deps: ResetDeps, input: Record<string, unknown>): Promise<RequestResetResult> {
  const { db, hmacSecret, now } = deps;
  const typed = text(input.identifier);
  const locale: Locale = isLocale(input.locale) ? input.locale : "ar";

  const empty = validate("required", typed);
  const rule = empty.ok ? validate("loginIdentifier", typed) : empty;
  if (!rule.ok) return { ok: false, code: "invalid", fieldErrors: { identifier: rule.code } };

  // Limits first: when blocked there is no lookup and no email.
  const idKey = identifierKey(hmacSecret, typed);
  const originK = originKey(hmacSecret, deps.originAddress);
  const decision = await checkBuckets(
    db,
    [
      { bucket: "reset_identifier", keyHash: idKey },
      { bucket: "reset_origin", keyHash: originK },
    ],
    now(),
  );
  if (!decision.allowed) {
    return decision.kind === "cooldown" ? { ok: false, code: "auth.cooldown" } : { ok: false, code: "auth.paused", retryInMinutes: decision.retryInMinutes };
  }
  const at = now();
  await Promise.all([recordEvent(db, "reset_identifier", idKey, at), recordEvent(db, "reset_origin", originK, at)]);

  // A mobile number finds the account; the email always comes from our own record.
  const isEmail = validate("email", typed).ok;
  const profile = isEmail ? await findProfileByEmail(db, rule.value) : await findProfileByMobile(db, rule.value);
  if (profile) {
    const token = await issueToken(db, profile.id, "reset_password", now());
    deps.queueReset({ to: profile.email, token, locale });
  }
  return { ok: true };
}

/** Whether the link on the reset page is still good. Does not use it up. */
export async function checkResetToken(db: AppDb, token: unknown, now: Date): Promise<boolean> {
  return isTokenUsable(db, token, "reset_password", now);
}

export type CompleteResetField = "password" | "passwordConfirm";

export type CompleteResetResult =
  | { ok: true }
  | { ok: false; code: "invalid"; fieldErrors: Partial<Record<CompleteResetField, ErrorCode>> }
  | { ok: false; code: "auth.linkInvalid" | "auth.genericError" };

/**
 * Saves the new password. The password rule and the match are checked first, so a typing mistake does not use the link
 * up. Then the token is used atomically, the password is set and the email confirmed at Supabase, every session of the
 * account is revoked, its sign-in counters are cleared and the "changed" notice is queued. The person is not signed in.
 * A used, expired, replaced or unknown token changes nothing.
 */
export async function completePasswordResetCore(deps: ResetDeps, input: Record<string, unknown>): Promise<CompleteResetResult> {
  const { db, now } = deps;
  const locale: Locale = isLocale(input.locale) ? input.locale : "ar";

  const fieldErrors: Partial<Record<CompleteResetField, ErrorCode>> = {};
  const typed = text(input.password);
  const empty = validate("required", typed);
  const rule = empty.ok ? validate("password", typed) : empty;
  if (!rule.ok) fieldErrors.password = rule.code;
  const confirmText = text(input.passwordConfirm);
  const confirmEmpty = validate("required", confirmText);
  if (!confirmEmpty.ok) fieldErrors.passwordConfirm = confirmEmpty.code;
  else {
    const match = passwordConfirm(typed, confirmText);
    if (!match.ok) fieldErrors.passwordConfirm = match.code;
  }
  if (!rule.ok || Object.keys(fieldErrors).length > 0) return { ok: false, code: "invalid", fieldErrors };

  const consumed = await consumeToken(db, input.token, "reset_password", now());
  if (!consumed) return { ok: false, code: "auth.linkInvalid" };

  // `rule.value` is the password with Arabic-Indic digits turned into Western digits (FR-003a).
  const saved = await deps.auth.setPasswordAndConfirm(consumed.accountId, rule.value);
  if (!saved) return { ok: false, code: "auth.genericError" };

  await revokeAllForAccount(db, consumed.accountId, now());
  await deps.auth.endAllSessions(consumed.accountId);

  const profile = await findProfileById(db, consumed.accountId);
  if (profile) {
    await clearCounters(db, CLEARED_BY_RESET, [identifierKey(deps.hmacSecret, profile.email), identifierKey(deps.hmacSecret, profile.mobile)]);
    deps.queueChanged({ to: profile.email, locale });
  }
  return { ok: true };
}
