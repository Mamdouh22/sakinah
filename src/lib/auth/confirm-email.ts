import { isLocale, type Locale } from "@/i18n/routing";
import { findProfileByEmail, findProfileByMobile } from "@/lib/auth/accounts";
import { consumeTokenWithContext, isTokenUsable, issueToken } from "@/lib/auth/tokens";
import type { AppDb } from "@/lib/db/types";
import { logError } from "@/lib/log";
import { identifierKey } from "@/lib/rate-limit/keys";
import { checkBuckets, recordEvent } from "@/lib/rate-limit/store";
import { validate } from "@/lib/validation";
import type { ErrorCode } from "@/lib/validation";
import { issueContinuationToken, readContinuation, type ContinuationAuthority } from "@/lib/booking/continuation";

/**
 * Confirming an email address (T045, contracts/auth-actions.md `resendConfirmation` and `confirmEmail`).
 * The pure cores take their dependencies as arguments so the unit tests can fake Supabase and the mailer.
 */

export type ConfirmAuth = {
  /** Whether Supabase already has the email confirmed for this user. */
  isConfirmed(id: string): Promise<boolean>;
  /** Marks the email confirmed at Supabase. */
  confirmEmail(id: string): Promise<boolean>;
};

export type ConfirmDeps = {
  booking?: ContinuationAuthority;
  db: AppDb;
  hmacSecret: string;
  now: () => Date;
  auth: ConfirmAuth;
  queueConfirmation(message: { to: string; token: string; locale: Locale }): void;
  /**
   * Runs once the email is confirmed (slice 003, research R-08): it makes a professional application reviewable. It does
   * nothing for an account that has no application, so a client's confirmation is exactly as before.
   */
  afterConfirmed(accountId: string): Promise<void>;
};

export type ResendResult =
  | { ok: true }
  | { ok: false; code: "invalid"; fieldErrors: { identifier: ErrorCode } }
  | { ok: false; code: "auth.cooldown" }
  | { ok: false; code: "auth.paused"; retryInMinutes: number };

/**
 * Sends a new confirmation email when the identifier matches an account that still needs confirming. The answer is
 * the same for any input that passes validation (neutral), and the limit is checked and counted from the typed
 * text alone, before any lookup, so a known and an unknown address follow the same path.
 */
export async function resendConfirmationCore(deps: ConfirmDeps, input: Record<string, unknown>): Promise<ResendResult> {
  const { db, hmacSecret, now } = deps;
  const typed = typeof input.identifier === "string" ? input.identifier : "";
  const locale: Locale = isLocale(input.locale) ? input.locale : "ar";

  const empty = validate("required", typed);
  const rule = empty.ok ? validate("loginIdentifier", typed) : empty;
  if (!rule.ok) return { ok: false, code: "invalid", fieldErrors: { identifier: rule.code } };

  const key = identifierKey(hmacSecret, typed);
  const decision = await checkBuckets(db, [{ bucket: "confirm_target", keyHash: key }], now());
  if (!decision.allowed) {
    return decision.kind === "cooldown" ? { ok: false, code: "auth.cooldown" } : { ok: false, code: "auth.paused", retryInMinutes: decision.retryInMinutes };
  }
  await recordEvent(db, "confirm_target", key, now());

  // A mobile number finds the account's email; an email finds it directly. The email always comes from our own record.
  const isEmail = validate("email", typed).ok;
  const profile = isEmail ? await findProfileByEmail(db, rule.value) : await findProfileByMobile(db, rule.value);
  if (profile && !(await deps.auth.isConfirmed(profile.id))) {
    if (deps.booking) {
      const context = await readContinuation(db, deps.booking);
      if (!context || context.signupAccountId !== profile.id || context.state !== "pending") return { ok: true };
    }
    let token: string;
    if (deps.booking) {
      try { token = await issueContinuationToken(db, deps.booking, profile.id, now(), "resend"); }
      catch { return { ok: true }; } // A simultaneous completed claim/rebind is a neutral refusal, never account evidence.
    } else token = await issueToken(db, profile.id, "confirm_email", now());
    deps.queueConfirmation({ to: profile.email, token, locale });
  }
  return { ok: true };
}

/** Whether the link on the confirm page is still good. Does not use it up. */
export async function checkConfirmToken(db: AppDb, token: unknown, now: Date): Promise<boolean> {
  return isTokenUsable(db, token, "confirm_email", now);
}

export type ConfirmResult = { ok: true; continuation?: { id: string; locale: string; accountId: string; tokenId: string } } | { ok: false; code: "auth.linkInvalid" | "auth.genericError" };

/**
 * The button on the confirm page. The token is used up atomically first; only then is the email marked confirmed at
 * Supabase. A used, expired, replaced or unknown token all give `auth.linkInvalid`.
 */
export async function confirmEmailCore(deps: ConfirmDeps, token: unknown): Promise<ConfirmResult> {
  const consumed = await consumeTokenWithContext(deps.db, token, "confirm_email", deps.now());
  if (!consumed) return { ok: false, code: "auth.linkInvalid" };
  let confirmed = false;
  try { confirmed = await deps.auth.confirmEmail(consumed.accountId); } catch { /* Used links stay used; recovery is a new rate-limited link. */ }
  if (!confirmed) return { ok: false, code: "auth.genericError" };
  try {
    await deps.afterConfirmed(consumed.accountId);
  } catch (error) {
    // The email is confirmed and the link is used up, so this must not fail the person. The application status page
    // runs the same idempotent step again when it loads (research R-08).
    logError("after_confirmed_failed", error);
  }
  return { ok: true, ...(consumed.continuation ? { continuation: { ...consumed.continuation, accountId: consumed.accountId, tokenId: consumed.tokenId } } : {}) };
}
