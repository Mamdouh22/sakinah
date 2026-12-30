import { isLocale, type Locale } from "@/i18n/routing";
import { insertClientProfileOrRemoveUser, findProfileByEmail, findProfileByMobile } from "@/lib/auth/accounts";
import { issueToken } from "@/lib/auth/tokens";
import type { AppDb } from "@/lib/db/types";
import { identifierKey, originKey } from "@/lib/rate-limit/keys";
import { checkBuckets, recordEvent } from "@/lib/rate-limit/store";
import { passwordConfirm, validate, type ErrorCode } from "@/lib/validation";
import type { FieldCode, SignUpField } from "./sign-up-codes";
import { issueContinuationToken, readContinuation, type ContinuationAuthority } from "@/lib/booking/continuation";

export type { FieldCode, SignUpField } from "./sign-up-codes";

/**
 * Sign-up core (T044, contracts/auth-actions.md `signUp`). Everything it needs from outside is passed in, so the unit
 * tests use a fake auth service and a fake mailer. Order: validate, limits, clashes, auth user, profile (role client
 * only), confirmation token, email queued for after the response.
 *
 * The input is read field by field. Nothing else is looked at, so a submitted `role` (or anything extra) is ignored.
 */

export type SignUpResult =
  | { ok: true; email: string }
  | { ok: false; code: "invalid" | "taken"; fieldErrors: Partial<Record<SignUpField, FieldCode>> }
  | { ok: false; code: "auth.paused"; retryInMinutes: number }
  | { ok: false; code: "auth.genericError" };

export type AuthAdmin = {
  /** Creates the user with the email NOT confirmed. Returns `exists` when Supabase already has that email. */
  createUser(email: string, password: string): Promise<{ ok: true; id: string } | { ok: false; reason: "exists" | "failed" }>;
  deleteUser(id: string): Promise<void>;
};

export type SignUpDeps = {
  booking?: ContinuationAuthority;
  db: AppDb;
  hmacSecret: string;
  now: () => Date;
  /** The caller's address, from the host's trusted forwarding header. */
  originAddress: string;
  auth: AuthAdmin;
  /** Sends the confirmation email after the response. Never awaited by the core. */
  queueConfirmation(message: { to: string; token: string; locale: Locale }): void;
};

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export async function signUpCore(deps: SignUpDeps, input: Record<string, unknown>): Promise<SignUpResult> {
  const { db, hmacSecret, now } = deps;
  if (deps.booking) {
    const context = await readContinuation(db, deps.booking);
    if (!context?.bookingId || context.state !== "pending") return { ok: false, code: "auth.genericError" };
  }
  const locale: Locale = isLocale(input.locale) ? input.locale : "ar";

  // 1. Validate with the shared module. Input that fails is not counted (it is not a guess).
  const fieldErrors: Partial<Record<SignUpField, FieldCode>> = {};
  const fail = (field: SignUpField, code: ErrorCode) => {
    fieldErrors[field] ??= code;
  };
  const checked = (rule: "name" | "email" | "mobile" | "password", field: SignUpField, value: string) => {
    const empty = validate("required", value);
    if (!empty.ok) return void fail(field, empty.code);
    const result = validate(rule, value);
    if (!result.ok) return void fail(field, result.code);
    return result.value;
  };

  const fullName = checked("name", "fullName", text(input.fullName));
  const email = checked("email", "email", text(input.email))?.toLowerCase();
  const mobile = checked("mobile", "mobile", text(input.mobile));
  // The password is normalised (Arabic-Indic digits to 0-9) before it is compared or sent (FR-003a).
  const password = checked("password", "password", text(input.password));
  const confirmText = text(input.passwordConfirm);
  const confirmEmpty = validate("required", confirmText);
  if (!confirmEmpty.ok) fail("passwordConfirm", confirmEmpty.code);
  else {
    const match = passwordConfirm(text(input.password), confirmText);
    if (!match.ok) fail("passwordConfirm", match.code);
  }
  const terms = validate("terms", text(input.acceptTerms) || (input.acceptTerms === true ? "true" : ""));
  if (!terms.ok) fail("acceptTerms", terms.code);

  if (Object.keys(fieldErrors).length > 0 || !fullName || !email || !mobile || !password) {
    return { ok: false, code: "invalid", fieldErrors };
  }

  // 2. Limits come first (rule 1). Nothing is looked up or created while the origin is paused.
  const origin = originKey(hmacSecret, deps.originAddress);
  const decision = await checkBuckets(
    db,
    [
      { bucket: "signup_origin", keyHash: origin },
      { bucket: "signup_clash_origin", keyHash: origin },
    ],
    now(),
  );
  if (!decision.allowed) {
    return decision.kind === "paused"
      ? { ok: false, code: "auth.paused", retryInMinutes: decision.retryInMinutes }
      : { ok: false, code: "auth.paused", retryInMinutes: 1 };
  }
  // A submission that passed validation counts, whatever its outcome.
  await recordEvent(db, "signup_origin", origin, now());

  // 3. Clashes on the lowercase email and the normalised mobile number (all four cases of the Q1 decision).
  const [byEmail, byMobile] = await Promise.all([findProfileByEmail(db, email), findProfileByMobile(db, mobile)]);
  const clash = clashErrors(Boolean(byEmail), Boolean(byMobile));
  if (clash) return taken(deps, origin, clash);

  // 4. The auth user, not confirmed. An email only Supabase knows (no profile) is also "already registered".
  const created = await deps.auth.createUser(email, password);
  if (!created.ok) {
    if (created.reason === "exists") return taken(deps, origin, { email: "auth.emailTaken" });
    return { ok: false, code: "auth.genericError" };
  }

  // 5. The profile, role `client` only. A unique index decides a race; the loser's auth user is removed.
  const inserted = await insertClientProfileOrRemoveUser(
    db,
    { id: created.id, fullName, email, mobile, preferredLanguage: locale, termsAcceptedAt: now() },
    (id) => deps.auth.deleteUser(id),
  );
  if (!inserted.ok) {
    if (inserted.clash === "mobile") return taken(deps, origin, { mobile: "auth.mobileTaken" });
    if (inserted.clash === "email") return taken(deps, origin, { email: "auth.emailTaken" });
    return { ok: false, code: "auth.genericError" };
  }

  // 6. The confirmation token and the email (after the response). The send also starts the one-per-minute resend gap.
  let token: string;
  try {
    token = deps.booking ? await issueContinuationToken(db, deps.booking, created.id, now(), "signup") : await issueToken(db, created.id, "confirm_email", now());
  } catch (error) {
    if (!deps.booking) throw error;
    await deps.auth.deleteUser(created.id);
    return { ok: false, code: "auth.genericError" };
  }
  await recordEvent(db, "confirm_target", identifierKey(hmacSecret, email), now());
  deps.queueConfirmation({ to: email, token, locale });
  return { ok: true, email: deps.booking ? "" : email };
}

function clashErrors(emailTaken: boolean, mobileTaken: boolean): Partial<Record<SignUpField, FieldCode>> | null {
  if (!emailTaken && !mobileTaken) return null;
  return {
    ...(emailTaken ? { email: "auth.emailTaken" as const } : {}),
    ...(mobileTaken ? { mobile: "auth.mobileTaken" as const } : {}),
  };
}

async function taken(deps: SignUpDeps, origin: string, fieldErrors: Partial<Record<SignUpField, FieldCode>>): Promise<SignUpResult> {
  await recordEvent(deps.db, "signup_clash_origin", origin, deps.now());
  if (deps.booking) return { ok: true, email: "" };
  return { ok: false, code: "taken", fieldErrors };
}

