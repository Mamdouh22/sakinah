import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getEnv } from "@/lib/env";
import { logError } from "@/lib/log";
import { SK_MODE_COOKIE, parseSessionMode, sessionCookieAttributes, skModeCookie, type CookieAttributes } from "./cookies";
import { sessionIdFromAccessToken } from "./session-id";
import type { SignInAuthResult } from "./sign-in";

/**
 * The only place a Supabase client is made (research R-01). The browser never calls Supabase: nothing here may be
 * imported by a client component (tests/unit/auth/supabase-cookies.test.ts scans for it). Keys are read from the
 * server-only environment (src/lib/env.ts) and are never logged.
 */

/** Secret-key client: creates users, confirms emails, sets passwords. It keeps no session of its own. */
export function adminClient(): SupabaseClient {
  const env = getEnv();
  return createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}

/**
 * Publishable-key client for the signed-in person, built with @supabase/ssr. Session cookies are written through the
 * rules in cookies.ts: HTTP-only, no expiry when "Stay signed in" is not ticked, 30 days when it is, driven by the
 * `sk_mode` cookie. Call it inside a server action, a route handler or a server component.
 */
/**
 * Checks a password at Supabase for the sign-in action. The session cookies the library produces are held in memory
 * and reach the browser only when `commit(mode)` is called, after the role is known (R-07, R-12): so the lifetime rule
 * "no expiry unless ticked, 30 days if ticked, never for admin" is applied inside the cookie write, exactly as in
 * `serverClient()`, and a rejected login writes no cookie at all. Call it inside a server action.
 */
export async function signInWithPassword(email: string, password: string): Promise<SignInAuthResult> {
  const env = getEnv();
  const store = await cookies();
  const secure = process.env.NODE_ENV === "production";
  const jar = new Map<string, { value: string; options: CookieAttributes }>();
  const client = createServerClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: true, detectSessionInUrl: false },
    cookies: {
      getAll: () => [...jar].map(([name, entry]) => ({ name, value: entry.value })),
      setAll: (toSet) => {
        for (const { name, value, options } of toSet) {
          if (value === "") jar.delete(name);
          else jar.set(name, { value, options: options as CookieAttributes });
        }
      },
    },
  });

  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session || !data.user) {
    if (error?.code === "email_not_confirmed") return { ok: false, reason: "unconfirmed" };
    if (error?.code === "invalid_credentials") return { ok: false, reason: "invalid" };
    logError("auth_sign_in_failed", error, { status: error?.status });
    return { ok: false, reason: "failed" };
  }
  // Let the library finish writing its cookies into the jar.
  await client.auth.getSession();
  const sessionId = sessionIdFromAccessToken(data.session.access_token);
  if (!sessionId) {
    logError("auth_sign_in_failed", new Error("no session id"));
    await client.auth.signOut({ scope: "local" });
    return { ok: false, reason: "failed" };
  }

  return {
    ok: true,
    userId: data.user.id,
    sessionId,
    commit(mode) {
      for (const [name, entry] of jar) {
        store.set(name, entry.value, sessionCookieAttributes(entry.options, mode, { value: entry.value, secure }));
      }
      // Cookies of an earlier session that this one does not replace (for example extra chunks) are removed.
      for (const { name } of store.getAll()) if (name.startsWith("sb-") && !jar.has(name)) store.delete(name);
      const marker = skModeCookie(mode, secure);
      store.set(marker.name, marker.value, marker.attributes);
    },
    async discard() {
      await client.auth.signOut({ scope: "local" });
    },
  };
}

export async function serverClient(): Promise<SupabaseClient> {
  const env = getEnv();
  const store = await cookies();
  const secure = process.env.NODE_ENV === "production";
  return createServerClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (toSet) => {
        // A token refresh keeps the lifetime chosen at sign-in. The tick box is read from the cookie, not from the request.
        const mode = parseSessionMode(store.get(SK_MODE_COOKIE)?.value);
        try {
          for (const { name, value, options } of toSet) {
            store.set(name, value, sessionCookieAttributes(options, mode, { value, secure }));
          }
        } catch {
          // A server component cannot write cookies. A refreshed session is written on the next action or route.
        }
      },
    },
  }) as unknown as SupabaseClient;
}
