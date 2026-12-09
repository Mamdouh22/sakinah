import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { parseLocaleCookie } from "./i18n/locale-cookie";
import { LOCALE_COOKIE, routing } from "./i18n/routing";

const intl = createMiddleware(routing);

/**
 * Locale routing and the remembered language choice only. No data is touched.
 *
 * With `localeDetection: false`, next-intl ignores the NEXT_LOCALE cookie (verified by
 * tests/e2e/language-memory.spec.ts, step 3, research R-10). So this step reads the cookie itself:
 * an unprefixed request whose cookie says `en` is redirected to `/en`. Accept-Language is never read.
 */
export default function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const prefixed = pathname === "/en" || pathname.startsWith("/en/");
  const remembered = parseLocaleCookie(request.cookies.get(LOCALE_COOKIE)?.value);
  if (!prefixed && remembered === "en") {
    const url = request.nextUrl.clone();
    url.pathname = `/en${pathname === "/" ? "" : pathname}`;
    url.search = search;
    return NextResponse.redirect(url);
  }
  return intl(request);
}

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
