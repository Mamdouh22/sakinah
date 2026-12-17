import { createTranslator } from "next-intl";
import { directionOf, type Locale } from "@/i18n/routing";
import { EMAIL_TOKENS as k } from "@/theme/tokens";
import { localePath } from "./links";
import type { EmailMessage } from "./types";

/**
 * The shared email frame (G39, contracts/email-messages.md): one column at most 560 wide, the name at the top, one card,
 * one button with a visible text link below it, the validity line, the "not requested" line, a support line and a
 * footer. Colours, type and sizes come from src/theme/tokens.ts, because email programs do not support CSS variables.
 * Text comes from the `email` namespace of the translation files. The HTML is built as text (no React renderer), with
 * every value escaped. A plain-text copy with the full link is always produced.
 *
 * The three emails themselves (confirm, reset, password changed) use `renderEmail`. The confirmation email is below.
 */

type Messages = Record<string, unknown>;

const loaders: Record<Locale, () => Promise<{ default: Messages }>> = {
  ar: () => import("../../../messages/ar.json"),
  en: () => import("../../../messages/en.json"),
};

/** Translator for one language, outside any request (emails are built after the response). */
export async function emailTranslators(locale: Locale) {
  const messages = (await loaders[locale]()).default;
  return {
    email: createTranslator({ locale, messages, namespace: "email" } as never) as (key: string, values?: Record<string, string>) => string,
    common: createTranslator({ locale, messages, namespace: "common" } as never) as (key: string, values?: Record<string, string>) => string,
  };
}

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export type FrameParts = {
  locale: Locale;
  appName: string;
  subject: string;
  body: string;
  /** The one primary button. Left out for the "password changed" notice, which has no link. */
  button?: { label: string; link: string };
  /** The review team's own words, shown escaped and as written in a quoted block (slice 003 emails). */
  quote?: { label: string; text: string };
  linkFallback: string;
  validity?: string;
  notRequested: string;
  support: string;
};

export function renderFrame(parts: FrameParts): { subject: string; html: string; text: string } {
  const dir = directionOf(parts.locale);
  const start = dir === "rtl" ? "right" : "left"; // physical-ok: email programs need physical alignment
  const font = `font-family:${k.font};`;
  const muted = `color:${k.colour.ink3};font-size:${k.fontSize.caption};line-height:1.6;`;

  const button = parts.button
    ? `<tr><td style="padding:${k.space.s5} 0 ${k.space.s3} 0;">
        <a href="${escapeHtml(parts.button.link)}" style="display:inline-block;min-height:${k.size.touch};line-height:${k.size.primary};padding:0 ${k.space.s5};background:${k.colour.primary};color:${k.colour.white};${font}font-size:${k.fontSize.ui};font-weight:500;text-decoration:none;border-radius:${k.radius.card};">${escapeHtml(parts.button.label)}</a>
      </td></tr>
      <tr><td style="${muted}${font}padding-bottom:${k.space.s4};">${escapeHtml(parts.linkFallback)}<br><a href="${escapeHtml(parts.button.link)}" style="color:${k.colour.deep};word-break:break-all;">${escapeHtml(parts.button.link)}</a></td></tr>`
    : "";

  const quote = parts.quote
    ? `<tr><td style="${muted}${font}padding-top:${k.space.s4};">${escapeHtml(parts.quote.label)}</td></tr>
        <tr><td style="${font}font-size:${k.fontSize.body};line-height:1.6;color:${k.colour.ink};padding:${k.space.s3} ${k.space.s4};border-${start}:3px solid ${k.colour.border};white-space:pre-wrap;">${escapeHtml(parts.quote.text)}</td></tr>`
    : "";

  const validity = parts.validity ? `<tr><td style="${muted}${font}padding-bottom:${k.space.s2};">${escapeHtml(parts.validity)}</td></tr>` : "";

  const html = `<!doctype html>
<html lang="${parts.locale}" dir="${dir}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(parts.subject)}</title></head>
<body style="margin:0;padding:0;background:${k.colour.canvas};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" dir="${dir}" style="background:${k.colour.canvas};">
<tr><td align="center" style="padding:${k.space.s5} ${k.space.s4};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" dir="${dir}" style="max-width:${k.size.emailMax};text-align:${start};">
    <tr><td style="padding:0 0 ${k.space.s4} 0;${font}font-size:${k.fontSize.card};font-weight:600;color:${k.colour.deep};">${escapeHtml(parts.appName)}</td></tr>
    <tr><td style="background:${k.colour.white};border:1px solid ${k.colour.border};border-radius:${k.radius.card};padding:${k.space.s5};">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" dir="${dir}" style="text-align:${start};">
        <tr><td style="${font}font-size:${k.fontSize.body};line-height:1.6;color:${k.colour.ink};">${escapeHtml(parts.body)}</td></tr>
        ${quote}
        ${button}
        ${validity}
        <tr><td style="${muted}${font}padding-bottom:${k.space.s2};">${escapeHtml(parts.notRequested)}</td></tr>
        <tr><td style="${muted}${font}">${escapeHtml(parts.support)}</td></tr>
      </table>
    </td></tr>
    <tr><td style="padding:${k.space.s4} 0 0 0;${muted}${font}">${escapeHtml(parts.appName)}</td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;

  const lines = [parts.appName, "", parts.body];
  if (parts.quote) lines.push("", `${parts.quote.label}:`, parts.quote.text);
  if (parts.button) lines.push("", `${parts.button.label}:`, parts.button.link);
  if (parts.validity) lines.push("", parts.validity);
  lines.push("", parts.notRequested, parts.support);
  return { subject: parts.subject, html, text: lines.join("\n") };
}

export type EmailSpec = {
  /** Keys inside the `email` namespace, for example "confirm.subject". */
  subjectKey: string;
  bodyKey: string;
  buttonKey?: string;
  validityKey?: string;
  /** The admin's text and the translation key of its label. */
  quote?: { labelKey: string; text: string };
  /** Required when `buttonKey` is given. The full link, built with the locale-prefix rule. */
  link?: string;
};

/** Builds one email in one language from the translation files. */
export async function renderEmail(locale: Locale, spec: EmailSpec) {
  const { email, common } = await emailTranslators(locale);
  const button = spec.buttonKey && spec.link ? { label: email(spec.buttonKey), link: spec.link } : undefined;
  return renderFrame({
    locale,
    appName: common("appName"),
    subject: email(spec.subjectKey),
    body: email(spec.bodyKey),
    button,
    quote: spec.quote ? { label: email(spec.quote.labelKey), text: spec.quote.text } : undefined,
    linkFallback: email("linkFallback"),
    validity: spec.validityKey ? email(spec.validityKey) : undefined,
    notRequested: email("notRequested"),
    // The contact details are not supplied yet, so the support line shows the translated placeholder.
    support: email("support", { contact: email("supportContactPlaceholder") }),
  });
}

/** The confirmation email (T046): subject, body, button, validity and the not-requested line, all from the `email` namespace. */
export async function confirmEmailMessage(input: { to: string; locale: Locale; link: string }): Promise<EmailMessage> {
  const { subject, html, text } = await renderEmail(input.locale, {
    subjectKey: "confirm.subject",
    bodyKey: "confirm.body",
    buttonKey: "confirm.button",
    validityKey: "confirm.validity",
    link: input.link,
  });
  return { to: input.to, subject, html, text };
}

/** The reset email (T071): sent to the account's email only, with the one-hour, single-use validity line. */
export async function resetPasswordMessage(input: { to: string; locale: Locale; link: string }): Promise<EmailMessage> {
  const { subject, html, text } = await renderEmail(input.locale, {
    subjectKey: "reset.subject",
    bodyKey: "reset.body",
    buttonKey: "reset.button",
    validityKey: "reset.validity",
    link: input.link,
  });
  return { to: input.to, subject, html, text };
}

/** The "password changed" notice (T071): no link and no password; the not-requested line points the person to reset again. */
export async function passwordChangedMessage(input: { to: string; locale: Locale }): Promise<EmailMessage> {
  const { subject, html, text } = await renderEmail(input.locale, { subjectKey: "changed.subject", bodyKey: "changed.body" });
  return { to: input.to, subject, html, text };
}

/**
 * The four slice 003 emails (contracts/email-messages.md). None carries a password, a document, a document link, a
 * licence number, an identity number or a mobile number, and the admin email carries no name: none of these is even an
 * input here. `text` is the admin's own reason or message, quoted as written.
 */
export type ApplicationEmailEvent = "application_ready" | "application_approved" | "application_needs_info" | "application_rejected";

const APPLICATION_EMAILS = {
  application_ready: { group: "application.ready", path: "/admin/applications", label: null },
  application_approved: { group: "application.approved", path: "/sign-in", label: null },
  application_needs_info: { group: "application.needsInfo", path: "/application/update", label: "application.needsInfo.label" },
  application_rejected: { group: "application.rejected", path: "/application/reapply", label: "application.rejected.label" },
} as const;

export async function applicationEmailMessage(input: { event: ApplicationEmailEvent; to: string; locale: Locale; baseUrl: string; text?: string | null }): Promise<EmailMessage> {
  const def = APPLICATION_EMAILS[input.event];
  const link = `${input.baseUrl.replace(/\/+$/, "")}${localePath(input.locale, def.path)}`;
  const { subject, html, text } = await renderEmail(input.locale, {
    subjectKey: `${def.group}.subject`,
    bodyKey: `${def.group}.body`,
    buttonKey: `${def.group}.button`,
    quote: def.label && input.text ? { labelKey: def.label, text: input.text } : undefined,
    link,
  });
  return { to: input.to, subject, html, text };
}
