/**
 * Cookie rules for the sign-in session (research R-07, R-12; contracts/rate-limits-and-sessions.md, "Sessions").
 * Pure, so the rules can be tested without a browser or a Supabase project.
 *
 * @supabase/ssr always writes `maxAge` as 400 days and ignores `cookieOptions.maxAge`, so the lifetime rule
 * "no expiry unless ticked, 30 days if ticked" is applied here, on each cookie, just before it is written.
 */
export const SK_MODE_COOKIE = "sk_mode";

export type SessionMode = "keep" | "session";

/** 30 days, in seconds, for a ticked "Stay signed in". */
export const KEEP_SIGNED_IN_SECONDS = 30 * 24 * 60 * 60;

export type CookieAttributes = {
  path?: string;
  domain?: string;
  maxAge?: number;
  expires?: Date;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: boolean | "lax" | "strict" | "none";
};

/** Anything but an explicit "keep" is a browser-session cookie, the safe side. */
export function parseSessionMode(value: string | undefined | null): SessionMode {
  return value === "keep" ? "keep" : "session";
}

/**
 * The attributes a cookie is written with. Always HTTP-only, same-site lax, path "/", and secure outside local
 * development. A cookie that is being removed (empty value or `maxAge` of 0 or less) keeps its removal attributes.
 * Otherwise: no `maxAge` and no `expires` when the session is not ticked (the browser drops it when it closes),
 * and exactly 30 days when it is ticked.
 */
export function sessionCookieAttributes(
  attributes: CookieAttributes | undefined,
  mode: SessionMode,
  options: { value?: string; secure: boolean },
): CookieAttributes {
  const base: CookieAttributes = { ...attributes, path: "/", httpOnly: true, sameSite: "lax", secure: options.secure };
  const removing = options.value === "" || (typeof attributes?.maxAge === "number" && attributes.maxAge <= 0);
  if (removing) return base;
  delete base.expires;
  if (mode === "keep") return { ...base, maxAge: KEEP_SIGNED_IN_SECONDS };
  delete base.maxAge;
  return base;
}

/** The `sk_mode` cookie remembers the tick box, so a token refresh keeps the same lifetime. Same rules as the session. */
export function skModeCookie(mode: SessionMode, secure: boolean): { name: string; value: SessionMode; attributes: CookieAttributes } {
  return { name: SK_MODE_COOKIE, value: mode, attributes: sessionCookieAttributes(undefined, mode, { value: mode, secure }) };
}
