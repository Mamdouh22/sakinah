"use server";

import { redirect } from "@/i18n/navigation";
import { isLocale } from "@/i18n/routing";
import { confirmEmailCore, resendConfirmationCore, type ConfirmResult, type ResendResult } from "./confirm-email";
import { confirmDeps, signUpDeps } from "./deps";
import { signUpCore, type SignUpResult } from "./sign-up";
import { withTimeFloor } from "./timing";

/**
 * Server actions of the accounts slice (contracts/auth-actions.md). The browser calls these; it never calls Supabase.
 * Inputs arrive as plain objects of unknown shape and are read field by field inside the cores. Results carry codes and
 * field names only, never the typed values (FR-038).
 */

export async function signUp(input: Record<string, unknown>): Promise<SignUpResult> {
  return signUpCore(await signUpDeps(), input ?? {});
}

/** Always answers the same (neutral) unless a limit is hit. The response takes at least 600 ms for any input. */
export async function resendConfirmation(input: Record<string, unknown>): Promise<ResendResult> {
  return withTimeFloor(async () => resendConfirmationCore(confirmDeps(), input ?? {}));
}

/** The confirm page button. On success it redirects to sign-in with the `confirmed` notice. */
export async function confirmEmail(token: string, locale: string): Promise<Exclude<ConfirmResult, { ok: true }>> {
  const result = await confirmEmailCore(confirmDeps(), token);
  if (result.ok) {
    redirect({ href: { pathname: "/sign-in", query: { notice: "confirmed" } }, locale: isLocale(locale) ? locale : "ar" });
  }
  return result as Exclude<ConfirmResult, { ok: true }>;
}

