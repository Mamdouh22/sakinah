import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { isLocale, type Locale } from "@/i18n/routing";
import { db } from "@/lib/db/client";
import { now } from "./clock";
import { SK_MODE_COOKIE } from "./cookies";
import { decideAccess, resolveAccount, type AccountState, type CurrentAccount, type VerifiedLogin } from "./guard-rules";
import { landingPathFor } from "./landing";
import type { Role } from "./roles";
import { sessionIdFromAccessToken } from "./session-id";
import { serverClient } from "./supabase";

/**
 * The guards (T062, contracts/routes-and-guards.md). Every page and action of the three areas calls `requireRole`
 * itself: a layout is never the only check, and the cookie test in proxy.ts is only a shortcut.
 */

/** Asks Supabase whether the login in the cookies is genuine, then reads its session id. Null when it is not. */
export async function verifiedLogin(): Promise<VerifiedLogin> {
  try {
    const supabase = await serverClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;
    const { data: current } = await supabase.auth.getSession();
    const sessionId = sessionIdFromAccessToken(current.session?.access_token);
    return sessionId ? { userId: data.user.id, sessionId } : null;
  } catch {
    return null;
  }
}

/** Ends the browser's side of a session that failed our rules. A server component cannot write cookies; the proxy finishes that job. */
async function endBrowserSession(): Promise<void> {
  try {
    const supabase = await serverClient();
    await supabase.auth.signOut({ scope: "local" });
  } catch {
    // The row is already revoked, so the cookies are useless either way.
  }
  try {
    (await cookies()).delete(SK_MODE_COOKIE);
  } catch {
    // Not allowed while rendering a page.
  }
}

/** The state of this request's login, worked out once per request. */
export const getAccountState = cache(async (): Promise<AccountState> => {
  const store = await cookies();
  // No Supabase cookie at all: nobody is signed in, and Supabase is not contacted.
  if (!store.getAll().some((c) => c.name.startsWith("sb-"))) return { kind: "signedOut" };
  const state = await resolveAccount(db(), now(), await verifiedLogin());
  if (state.kind === "expired") await endBrowserSession();
  return state;
});

/** The signed-in person, or null. Never redirects. */
export async function getCurrentAccount(): Promise<CurrentAccount | null> {
  const state = await getAccountState();
  return state.kind === "ok" ? state.account : null;
}

/**
 * For the pages and actions of an area. `path` is the page being opened without the locale (for example
 * `/client/history`); it becomes `next` when the visitor has to sign in first.
 */
export async function requireRole(allowed: readonly Role[], path: string): Promise<CurrentAccount> {
  const found = await getLocale();
  const locale: Locale = isLocale(found) ? found : "ar";
  const decision = decideAccess(await getAccountState(), allowed, path, locale);
  if (decision.action === "redirect") redirect({ href: { pathname: decision.pathname, query: decision.query }, locale });
  return (decision as Extract<typeof decision, { action: "allow" }>).account;
}

/** Sign-in, sign-up and forgot-password send a signed-in visitor to their own area (FR-030a). The link pages never call this. */
export async function redirectIfSignedIn(locale: string): Promise<void> {
  const account = await getCurrentAccount();
  if (account) redirect({ href: landingPathFor(account.role), locale: isLocale(locale) ? locale : "ar" });
}

/**
 * Every page and action under `(professional)/pro/` calls this (FR-020). It is `requireRole(["professional"], path)`
 * and nothing more, so an applicant or rejected account is always sent to `/application`.
 */
export function requireProfessionalArea(path: string): Promise<CurrentAccount> {
  return requireRole(["professional"], path);
}
