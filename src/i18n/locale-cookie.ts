import { LOCALE_COOKIE, isLocale, type Locale } from "./routing";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

/** Returns the locale held by the cookie value, or Arabic for anything else. */
export function parseLocaleCookie(value: string | null | undefined): Locale {
  return isLocale(value) ? value : "ar";
}

/** Cookie string for the language choice: one year, SameSite=Lax, holds only `ar` or `en`. */
export function buildLocaleCookie(locale: Locale): string {
  return `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=${ONE_YEAR_SECONDS}; SameSite=Lax`;
}
