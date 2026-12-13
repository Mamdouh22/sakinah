import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { SK_MODE_COOKIE } from "./lib/auth/cookies";
import { refreshSessionCookies } from "./lib/auth/supabase-proxy";
import { parseLocaleCookie } from "./i18n/locale-cookie";
import { LOCALE_COOKIE, routing } from "./i18n/routing";

const intl = createMiddleware(routing);

/** The role areas (client, pro, admin and the application area of applicants), with or without the English prefix. */
const AREA = /^(?:\/en)?\/(?:client|pro|admin|application)(?:\/|$)/;
const SIGN_IN = /^(?:\/en)?\/sign-in\/?$/;

const hasAuthCookie = (request: NextRequest) => request.cookies.getAll().some((c) => c.name.startsWith("sb-"));

/**
 * Locale routing and the remembered language choice, then the sign-in plumbing: the cookie refresh (keeps the login fresh
 * under the lifetime rule of research R-07 and R-12, see supabase-proxy.ts) and a cheap early
 * redirect for the three areas. The redirect only looks for the presence of an auth cookie. It is never the authority:
 * every page and action of an area checks the login itself (src/lib/auth/guards.ts).
 *
 * With `localeDetection: false`, next-intl ignores the NEXT_LOCALE cookie (verified by
 * tests/e2e/language-memory.spec.ts, step 3, research R-10). So this step reads the cookie itself:
 * an unprefixed request whose cookie says `en` is redirected to `/en`. Accept-Language is never read.
 */
export default async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const prefixed = pathname === "/en" || pathname.startsWith("/en/");
  const remembered = parseLocaleCookie(request.cookies.get(LOCALE_COOKIE)?.value);
  if (!prefixed && remembered === "en") {
    const url = request.nextUrl.clone();
    url.pathname = `/en${pathname === "/" ? "" : pathname}`;
    url.search = search;
    return NextResponse.redirect(url);
  }

  const signedCookie = hasAuthCookie(request);

  // A visitor with no auth cookie asking for an area page is sent to sign-in, remembering the page.
  if (!signedCookie && AREA.test(pathname) && request.method === "GET") {
    const url = request.nextUrl.clone();
    url.pathname = prefixed ? "/en/sign-in" : "/sign-in";
    url.search = "";
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }

  // The sign-in page that follows an ended session also clears what is left of it in the browser.
  if (signedCookie && SIGN_IN.test(pathname) && request.nextUrl.searchParams.get("notice") === "sessionExpired") {
    const response = intl(request);
    for (const { name } of request.cookies.getAll()) {
      if (name.startsWith("sb-") || name === SK_MODE_COOKIE) response.cookies.set(name, "", { path: "/", maxAge: 0 });
    }
    return response;
  }

  // Refresh first, and hand the refreshed cookies to the page being rendered, so it never sees an out-of-date token.
  const pending = signedCookie ? await refreshSessionCookies(request) : [];
  for (const { name, value } of pending) {
    if (value === "") request.cookies.delete(name);
    else request.cookies.set(name, value);
  }
  const response = intl(request);
  for (const { name, value, options } of pending) response.cookies.set(name, value, options);
  return response;
}

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
