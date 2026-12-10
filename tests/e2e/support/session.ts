import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { loadTestEnv } from "./accounts";

/**
 * Helpers that talk to the development Supabase project with the PUBLISHABLE key, the way sign-in will. Sign-in itself
 * is a later story (US2), so a test that needs a signed-in browser builds the session cookies here, with the same
 * library the app uses, and adds them to the Playwright context. Passwords are passed in from memory and never logged.
 */

export function publishableKeyAvailable(): boolean {
  loadTestEnv();
  const key = (process.env.SUPABASE_PUBLISHABLE_KEY ?? "").trim();
  return key !== "" && !key.includes("YOUR_") && !key.startsWith("GENERATE_");
}

export const PUBLISHABLE_SKIP = "Skipped: SUPABASE_PUBLISHABLE_KEY is missing or still a placeholder in .env.local.";

/** Result of a direct sign-in: the error code (for example `email_not_confirmed`) or "ok". */
export async function signInResult(email: string, password: string): Promise<string> {
  loadTestEnv();
  const client = createClient(process.env.SUPABASE_URL ?? "", process.env.SUPABASE_PUBLISHABLE_KEY ?? "", {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const { error } = await client.auth.signInWithPassword({ email, password });
  return error ? (error.code ?? "error") : "ok";
}

export type BrowserCookie = { name: string; value: string; url: string; httpOnly: boolean; sameSite: "Lax" };

/** The session cookies a browser holds after signing in, written by @supabase/ssr itself (encoding and chunking included). */
export async function sessionCookies(email: string, password: string, baseUrl: string): Promise<BrowserCookie[]> {
  loadTestEnv();
  const jar = new Map<string, string>();
  const client = createServerClient(process.env.SUPABASE_URL ?? "", process.env.SUPABASE_PUBLISHABLE_KEY ?? "", {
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
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`Could not sign the test account in (${error.code ?? "error"}).`);
  // Give the library a moment to finish writing its cookies.
  await client.auth.getSession();
  return [...jar].map(([name, value]) => ({ name, value, url: baseUrl, httpOnly: true, sameSite: "Lax" as const }));
}
