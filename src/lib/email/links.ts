import { routing, type Locale } from "@/i18n/routing";

/**
 * Links in emails (contracts/email-messages.md, "Link rule"). Built with the foundation locale-prefix rule: the default
 * language (Arabic) has no prefix, English uses `/en`. One helper for the confirmation and the reset email.
 */
export function localePath(locale: Locale, path: string): string {
  return locale === routing.defaultLocale ? path : `/${locale}${path}`;
}

function emailLink(baseUrl: string, locale: Locale, path: string, token: string): string {
  return `${baseUrl.replace(/\/+$/, "")}${localePath(locale, path)}?token=${encodeURIComponent(token)}`;
}

export function confirmEmailLink(baseUrl: string, locale: Locale, token: string): string {
  return emailLink(baseUrl, locale, "/confirm-email", token);
}

export function resetPasswordLink(baseUrl: string, locale: Locale, token: string): string {
  return emailLink(baseUrl, locale, "/reset-password", token);
}
