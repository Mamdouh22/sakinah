import { findProfileById, findProfileByMobile } from "@/lib/auth/accounts";
import type { AppDb } from "@/lib/db/types";
import { identifierKey, originKey } from "@/lib/rate-limit/keys";
import { checkBuckets, clearCounters, recordEvent } from "@/lib/rate-limit/store";
import { CLEARED_BY_SIGN_IN, strictest } from "@/lib/rate-limit/policy";
import { minutesLeft } from "@/lib/rate-limit/wait";
import { normalisePassword, validate, type ErrorCode } from "@/lib/validation";
import type { SessionMode } from "./cookies";
import { safeNextPath } from "./redirects";
import type { Role } from "./roles";
import { createSession } from "./sessions";
import { RESPONSE_FLOOR_MS, withTimeFloor } from "./timing";

/**
 * Sign-in core (T060, contracts/auth-actions.md `signIn`, research R-04). Everything outside is passed in, so the unit
 * tests use a fake auth service. Order, each step before the next:
 *   1. validate (input that fails is not a guess and is not counted)
 *   2. limits, from the typed text alone: blocked means no lookup, no password check, no call to the auth service
 *   3. find the account (a mobile number through `profiles.mobile`; an unknown identifier uses a reserved address)
 *   4. the auth service checks the password (normalised first, FR-003a)
 *   5. wrong details: count a failure for the identifier and the origin; unconfirmed email: not a failure
 *   6. success: clear the account's identifier counters (not the origin's), write the session row
 * The whole call takes at least 600 ms, so a known and an unknown identifier look the same in time too.
 */

/** An address that cannot belong to anyone (the `.invalid` top level is reserved). Unknown identifiers run against it. */
export const RESERVED_EMAIL = "no-account@sakinah.invalid";

export type SignInAuthResult =
  | {
      ok: true;
      userId: string;
      sessionId: string;
      /** Writes the browser cookies with the lifetime for `mode` (research R-07, R-12). Called once, after the role is known. */
      commit(mode: SessionMode): void;
      /** Ends the session at the auth service without writing any cookie (a login with no matching profile). */
      discard(): Promise<void>;
    }
  | { ok: false; reason: "invalid" | "unconfirmed" | "failed" };

export type SignInAuth = {
  /** Checks the password at the auth service. Nothing reaches the browser until `commit` is called. */
  signIn(email: string, password: string): Promise<SignInAuthResult>;
};

export type SignInDeps = {
  db: AppDb;
  hmacSecret: string;
  now: () => Date;
  /** The caller's address, from the host's trusted forwarding header. */
  originAddress: string;
  auth: SignInAuth;
  /** Minimum duration of the call. Defaults to 600 ms; tests pass 0. */
  floorMs?: number;
};

export type SignInResult =
  | { ok: true; role: Role; path: string }
  | { ok: false; code: "invalid"; fieldErrors: { identifier?: ErrorCode; password?: ErrorCode } }
  | { ok: false; code: "auth.invalidCredentials" }
  | { ok: false; code: "auth.emailNotConfirmed" }
  | { ok: false; code: "auth.paused"; retryInMinutes: number }
  | { ok: false; code: "auth.genericError" };

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export async function signInCore(deps: SignInDeps, input: Record<string, unknown>): Promise<SignInResult> {
  return withTimeFloor(() => run(deps, input), deps.floorMs ?? RESPONSE_FLOOR_MS);
}

async function run(deps: SignInDeps, input: Record<string, unknown>): Promise<SignInResult> {
  const { db, hmacSecret, now } = deps;
  const typed = text(input.identifier);
  const typedPassword = text(input.password);
  const keepSignedIn = input.keepSignedIn === true || input.keepSignedIn === "on" || input.keepSignedIn === "true";

  // 1. Validate. Only the identifier shape and "something typed" for the password: an old password is never re-judged.
  const fieldErrors: { identifier?: ErrorCode; password?: ErrorCode } = {};
  const empty = validate("required", typed);
  const rule = empty.ok ? validate("loginIdentifier", typed) : empty;
  if (!rule.ok) fieldErrors.identifier = rule.code;
  const passwordEmpty = validate("required", typedPassword);
  if (!passwordEmpty.ok) fieldErrors.password = passwordEmpty.code;
  if (!rule.ok || !passwordEmpty.ok) return { ok: false, code: "invalid", fieldErrors };

  // 2. Limits, before anything else. The keys come from the typed text alone, so an unknown identifier is blocked
  // exactly like a known one.
  const idKey = identifierKey(hmacSecret, typed);
  const originK = originKey(hmacSecret, deps.originAddress);
  const decision = await checkBuckets(
    db,
    [
      { bucket: "signin_identifier", keyHash: idKey },
      { bucket: "signin_origin", keyHash: originK },
    ],
    now(),
  );
  if (!decision.allowed) return paused(decision);

  // 3. Find the account. A mobile number leads to the email on the account; anything unknown runs against the reserved address.
  const isEmail = validate("email", typed).ok;
  let email = RESERVED_EMAIL;
  if (isEmail) email = rule.value.toLowerCase();
  else {
    const byMobile = await findProfileByMobile(db, rule.value);
    if (byMobile) email = byMobile.email;
  }

  // 4. The auth service checks the password (Arabic-Indic digits become Western digits first).
  const result = await deps.auth.signIn(email, normalisePassword(typedPassword));

  if (!result.ok) {
    if (result.reason === "unconfirmed") return { ok: false, code: "auth.emailNotConfirmed" }; // a correct password, not a guess
    if (result.reason === "failed") return { ok: false, code: "auth.genericError" };
    return countFailure(deps, idKey, originK);
  }

  // A login with no profile cannot be a person of this product. Treated like wrong details, and the session is dropped.
  const profile = await findProfileById(db, result.userId);
  if (!profile) {
    await result.discard();
    return countFailure(deps, idKey, originK);
  }

  // 6. Success: clear the identifier counters of the account (its email key and its mobile key), never the origin's.
  await clearCounters(db, CLEARED_BY_SIGN_IN, [idKey, identifierKey(hmacSecret, profile.email), identifierKey(hmacSecret, profile.mobile)]);
  // The tick box is ignored for admin: its session is 8 hours idle and its cookies have no expiry.
  const keep = profile.role !== "admin" && keepSignedIn;
  await createSession(db, { id: result.sessionId, accountId: profile.id, keepSignedIn: keep }, now());
  result.commit(keep ? "keep" : "session");

  return { ok: true, role: profile.role, path: safeNextPath(text(input.next), profile.role) };
}

function paused(decision: Exclude<Awaited<ReturnType<typeof checkBuckets>>, { allowed: true }>): SignInResult {
  return { ok: false, code: "auth.paused", retryInMinutes: decision.kind === "paused" ? decision.retryInMinutes : Math.max(1, Math.ceil(decision.retryInSeconds / 60)) };
}

/** Counts one failure for the identifier and for the origin. The failure that reaches the limit already shows the pause. */
async function countFailure(deps: SignInDeps, idKey: string, originK: string): Promise<SignInResult> {
  const at = deps.now();
  const [byId, byOrigin] = await Promise.all([recordEvent(deps.db, "signin_identifier", idKey, at), recordEvent(deps.db, "signin_origin", originK, at)]);
  const blocked = [byId, byOrigin].filter((s) => s.blockedUntil !== null && s.blockedUntil.getTime() > at.getTime());
  if (blocked.length > 0) {
    const worst = strictest(blocked.map((s) => ({ allowed: false as const, kind: "paused" as const, retryInMinutes: minutesLeft(s.blockedUntil as Date, at) })));
    return paused(worst as Exclude<typeof worst, { allowed: true }>);
  }
  return { ok: false, code: "auth.invalidCredentials" };
}
