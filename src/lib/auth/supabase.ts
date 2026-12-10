import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getEnv } from "@/lib/env";
import { SK_MODE_COOKIE, parseSessionMode, sessionCookieAttributes } from "./cookies";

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
