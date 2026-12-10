/**
 * The Supabase session id sits in the access token (the `session_id` claim). Reading it does not prove the token is
 * genuine: callers only use it after Supabase has verified the login (`getUser`), or right after Supabase has issued
 * the token itself at sign-in. Never logged.
 */
export function sessionIdFromAccessToken(token: string | null | undefined): string | null {
  if (typeof token !== "string") return null;
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const claims = JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as { session_id?: unknown };
    return typeof claims.session_id === "string" && /^[0-9a-f-]{36}$/i.test(claims.session_id) ? claims.session_id : null;
  } catch {
    return null;
  }
}
