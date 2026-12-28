import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import type { BrowserContext } from "@playwright/test";
import { sessionIdFromAccessToken } from "../../../src/lib/auth/session-id";
import { createTestAccount, loadTestEnv, seedAppSession, type TestAccount, type TestRole } from "./accounts";
import { validateTestProviderTarget } from "../../../src/lib/db/test-target";

/**
 * Helpers that talk to the development Supabase project with the PUBLISHABLE key, the way sign-in will. Sign-in itself
 * is a later story (US2), so a test that needs a signed-in browser builds the session cookies here, with the same
 * library the app uses, and adds them to the Playwright context. Passwords are passed in from memory and never logged.
 */

export function publishableKeyAvailable(): boolean {
  loadTestEnv();
  try { validateTestProviderTarget(process.env); return true; } catch { return false; }
}

export const PUBLISHABLE_SKIP = "Test setup rejected: isolated test provider configuration is missing or invalid.";

/** Result of a direct sign-in: the error code (for example `email_not_confirmed`) or "ok". */
export async function signInResult(email: string, password: string): Promise<string> {
  loadTestEnv();
  const providers = validateTestProviderTarget(process.env);
  const client = createClient(providers.url, providers.publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const { error } = await client.auth.signInWithPassword({ email, password });
  return error ? (error.code ?? "error") : "ok";
}

export type BrowserCookie = { name: string; value: string; url: string; httpOnly: boolean; sameSite: "Lax" };

/** The session cookies a browser holds after signing in, written by @supabase/ssr itself (encoding and chunking included). */
export async function sessionCookies(email: string, password: string, baseUrl: string): Promise<BrowserCookie[]> {
  return (await sessionCookiesWithId(email, password, baseUrl)).cookies;
}

/** Same, and also the Supabase session id (the key of the `app_sessions` row). */
export async function sessionCookiesWithId(email: string, password: string, baseUrl: string): Promise<{ cookies: BrowserCookie[]; sessionId: string | null }> {
  loadTestEnv();
  const providers = validateTestProviderTarget(process.env);
  const jar = new Map<string, string>();
  const client = createServerClient(providers.url, providers.publishableKey, {
    auth: { autoRefreshToken: false, persistSession: true, detectSessionInUrl: false },
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => {
        for (const c of list) {
          if (c.value === "") jar.delete(c.name);
          else jar.set(c.name, c.value);
        }
      },
    },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`Could not sign the test account in (${error.code ?? "error"}).`);
  // Give the library a moment to finish writing its cookies.
  await client.auth.getSession();
  return {
    cookies: [...jar].map(([name, value]) => ({ name, value, url: baseUrl, httpOnly: true, sameSite: "Lax" as const })),
    sessionId: sessionIdFromAccessToken(data.session?.access_token),
  };
}

/**
 * A browser that is already signed in, without going through the sign-in screen: the session cookies of a test account
 * plus the `app_sessions` row the guards require. For tests that are not about sign-in itself (the shell, the areas).
 */
export async function signInContext(context: BrowserContext, account: Pick<TestAccount, "id" | "email" | "password">, baseUrl = "http://localhost:3000"): Promise<void> {
  const { cookies, sessionId } = await sessionCookiesWithId(account.email, account.password, baseUrl);
  if (!sessionId) throw new Error("The test session has no session id.");
  await seedAppSession(sessionId, account.id);
  await context.addCookies(cookies);
}

// One account and one session per role and worker, reused by every test of that worker that asks for it.
const shared = new Map<TestRole, Promise<{ cookies: BrowserCookie[] }>>();

/** Signs a context in as a shared test account of the role (created on first use, deleted by the global teardown). */
export async function signInContextAs(context: BrowserContext, role: TestRole, baseUrl = "http://localhost:3000"): Promise<void> {
  let ready = shared.get(role);
  if (!ready) {
    ready = (async () => {
      const account = await createTestAccount(role, { fullName: `Shell ${role}` });
      const { cookies, sessionId } = await sessionCookiesWithId(account.email, account.password, baseUrl);
      if (!sessionId) throw new Error("The test session has no session id.");
      await seedAppSession(sessionId, account.id);
      return { cookies };
    })();
    shared.set(role, ready);
  }
  await context.addCookies((await ready).cookies);
}
