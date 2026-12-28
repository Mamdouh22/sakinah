import { createServerClient } from "@supabase/ssr";
import { validateTestProviderTarget } from "@/lib/db/test-target";
import { SK_MODE_COOKIE, parseSessionMode, sessionCookieAttributes, type CookieAttributes } from "./cookies";

/**
 * The second (and last) place a Supabase client is made: the session refresh in src/proxy.ts (research R-01, R-07,
 * R-12). It lives apart from supabase.ts because the proxy runs before any page and cannot use `next/headers`. It is
 * server-side only (the proxy), has no secret key, and is never imported by a client component
 * (tests/unit/auth/supabase-cookies.test.ts checks both).
 */
export type PendingCookie = { name: string; value: string; options: CookieAttributes };

/**
 * Asks Supabase to refresh the token when it is due and returns the cookies the library wants written. They carry the
 * lifetime rule of R-07 and R-12 (the library ignores `cookieOptions.maxAge`, so the rule is applied here, on each
 * cookie, from the `sk_mode` cookie). Does nothing when Supabase is not configured.
 */
export async function refreshSessionCookies(request: { cookies: { getAll(): { name: string; value: string }[]; get(name: string): { value: string } | undefined } }): Promise<PendingCookie[]> {
  let url = process.env.SUPABASE_URL;
  let key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (process.env.SAKINAH_TEST_MODE === "1") {
    try {
      const test = validateTestProviderTarget(process.env);
      url = test.url;
      key = test.publishableKey;
    } catch {
      return [];
    }
  }
  if (!url || !key || url.includes("YOUR_") || key.includes("YOUR_")) return [];

  const mode = parseSessionMode(request.cookies.get(SK_MODE_COOKIE)?.value);
  const secure = process.env.NODE_ENV === "production";
  const pending: PendingCookie[] = [];
  const supabase = createServerClient(url, key, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        for (const { name, value, options } of toSet) {
          pending.push({ name, value, options: sessionCookieAttributes(options as CookieAttributes, mode, { value, secure }) });
        }
      },
    },
  });
  try {
    await supabase.auth.getClaims();
  } catch {
    // A failed refresh leaves the cookies as they were; the guards decide what that means.
  }
  return pending;
}
