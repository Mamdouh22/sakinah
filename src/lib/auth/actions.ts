"use server";

import { cookies } from "next/headers";
import { redirect as redirectToPath } from "next/navigation";
import { redirect } from "@/i18n/navigation";
import { isLocale } from "@/i18n/routing";
import { db } from "@/lib/db/client";
import { now } from "./clock";
import { confirmEmailCore, resendConfirmationCore, type ConfirmResult, type ResendResult } from "./confirm-email";
import { SK_MODE_COOKIE } from "./cookies";
import { confirmDeps, resetDeps, signInDeps, signUpDeps } from "./deps";
import { verifiedLogin } from "./guards";
import { withLocalePrefix } from "./guard-rules";
import { completePasswordResetCore, requestPasswordResetCore, type CompleteResetResult, type RequestResetResult } from "./password-reset";
import { revokeSession } from "./sessions";
import { signInCore, type SignInResult } from "./sign-in";
import { signUpCore, type SignUpResult } from "./sign-up";
import { serverClient } from "./supabase";
import { withTimeFloor } from "./timing";
import { continuationAuthority, confirmationProof } from "@/lib/booking/continuation-http";
import { bridgePath, continuationCookie } from "@/lib/booking/continuation";
import { capabilityCookieOptions, capabilityHash } from "@/lib/booking/access";

/**
 * Server actions of the accounts slice (contracts/auth-actions.md). The browser calls these; it never calls Supabase.
 * Inputs arrive as plain objects of unknown shape and are read field by field inside the cores. Results carry codes and
 * field names only, never the typed values (FR-038).
 */

export async function signUp(input: Record<string, unknown>): Promise<SignUpResult> {
  const data = input ?? {}, deps = await signUpDeps();
  if (data.booking !== undefined) {
    const booking = await continuationAuthority(data.booking);
    if (!booking) return { ok: false, code: "auth.genericError" };
    return withTimeFloor(() => signUpCore({ ...deps, booking }, data));
  }
  return signUpCore(deps, data);
}

/** Always answers the same (neutral) unless a limit is hit. The response takes at least 600 ms for any input. */
export async function resendConfirmation(input: Record<string, unknown>): Promise<ResendResult> {
  return withTimeFloor(async () => {
    const data = input ?? {}, deps = confirmDeps();
    if (data.booking !== undefined) {
      const booking = await continuationAuthority(data.booking);
      if (!booking) return { ok: true as const };
      return resendConfirmationCore({ ...deps, booking }, data);
    }
    return resendConfirmationCore(deps, data);
  });
}

/** The confirm page button. On success it redirects to sign-in with the `confirmed` notice. */
export async function confirmEmail(token: string, locale: string): Promise<Exclude<ConfirmResult, { ok: true }>> {
  const result = await confirmEmailCore(confirmDeps(), token);
  if (result.ok) {
    if (result.continuation) {
      const context = result.continuation, store = await cookies();
      // Keep the original browser's capability, including its rate-limited recovery path.
      if (!capabilityHash(store.get(continuationCookie(context.id))?.value)) store.set(continuationCookie(context.id), confirmationProof(context.accountId, context.tokenId, context.id), capabilityCookieOptions);
      redirect({ href: { pathname: "/sign-in", query: { notice: "confirmed", next: bridgePath(context.id) } }, locale: isLocale(context.locale) ? context.locale : "ar" });
    }
    redirect({ href: { pathname: "/sign-in", query: { notice: "confirmed" } }, locale: isLocale(locale) ? locale : "ar" });
  }
  return result as Exclude<ConfirmResult, { ok: true }>;
}

/**
 * Sign in with an email or a mobile number (T061). On success it redirects to the landing path of the role, or to a
 * valid `next` of the same role, and does not return. Otherwise it returns a code and field names only, never the
 * typed values. Cookies are written inside the core, with the lifetime of the tick box (research R-07, R-12).
 */
export async function signIn(input: Record<string, unknown>): Promise<Exclude<SignInResult, { ok: true }>> {
  const data = input ?? {};
  const result = await signInCore(await signInDeps(), data);
  if (result.ok) redirectToPath(withLocalePrefix(result.path, isLocale(data.locale) ? data.locale : "ar"));
  return result as Exclude<SignInResult, { ok: true }>;
}

/** Ends this session only: revokes the row, signs out at Supabase, clears the cookies, goes to sign-in. */
export async function signOut(locale: string): Promise<void> {
  const login = await verifiedLogin();
  if (login) await revokeSession(db(), login.sessionId, now());
  try {
    await (await serverClient()).auth.signOut({ scope: "local" });
  } catch {
    // The row is revoked already; the cookies are cleared below in any case.
  }
  (await cookies()).delete(SK_MODE_COOKIE);
  redirect({ href: "/sign-in", locale: isLocale(locale) ? locale : "ar" });
}

/**
 * Asks for a reset link (T070). Always the same answer for any valid input, and at least 600 ms for any input. The link
 * goes to the account's email only. Nothing in the answer says whether an account matched.
 */
export async function requestPasswordReset(input: Record<string, unknown>): Promise<RequestResetResult> {
  return withTimeFloor(async () => requestPasswordResetCore(await resetDeps(), input ?? {}));
}

/**
 * Saves the new password (T070). On success it redirects to sign-in with the `passwordSaved` notice and does not sign the
 * person in; it does not touch whatever session this browser has for another account. Otherwise it returns a code only.
 */
export async function completePasswordReset(input: Record<string, unknown>): Promise<Exclude<CompleteResetResult, { ok: true }>> {
  const data = input ?? {};
  const result = await completePasswordResetCore(await resetDeps(), data);
  if (result.ok) redirect({ href: { pathname: "/sign-in", query: { notice: "passwordSaved" } }, locale: isLocale(data.locale) ? data.locale : "ar" });
  return result as Exclude<CompleteResetResult, { ok: true }>;
}
