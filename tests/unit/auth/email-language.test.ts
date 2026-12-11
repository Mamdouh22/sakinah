import { describe, expect, it } from "vitest";
import { confirmEmailLink, resetPasswordLink } from "@/lib/email/links";
import { confirmEmailMessage, passwordChangedMessage, resetPasswordMessage } from "@/lib/email/templates";
import type { Locale } from "@/i18n/routing";
import ar from "../../../messages/ar.json";
import en from "../../../messages/en.json";

/**
 * US4 / T075: each of the three emails (confirm, reset, password changed) in both languages. Direction and `lang` match the
 * language, every sentence comes from the `email` translation namespace, a plain-text copy exists, and the link follows
 * the locale-prefix rule (Arabic has no prefix, English starts /en).
 */

const BASE = "http://localhost:3000";
const TOKEN = "dGVzdC10b2tlbi1ub3QtcmVhbA";
const TO = "someone@example.test";

const messages = { ar, en } as const;
const DIR = { ar: "rtl", en: "ltr" } as const;
const OTHER = { ar: "ltr", en: "rtl" } as const;

type Built = Awaited<ReturnType<typeof confirmEmailMessage>>;
const LOCALES: Locale[] = ["ar", "en"];

async function build(kind: "confirm" | "reset" | "changed", locale: Locale): Promise<Built> {
  if (kind === "confirm") return confirmEmailMessage({ to: TO, locale, link: confirmEmailLink(BASE, locale, TOKEN) });
  if (kind === "reset") return resetPasswordMessage({ to: TO, locale, link: resetPasswordLink(BASE, locale, TOKEN) });
  return passwordChangedMessage({ to: TO, locale });
}

const decode = (html: string) => html.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const KINDS = ["confirm", "reset", "changed"] as const;

describe("the three emails in Arabic and English (T075)", () => {
  for (const locale of LOCALES) {
    for (const kind of KINDS) {
      describe(`${kind} (${locale})`, () => {
        it("has the right language and direction, and nothing in the other direction", async () => {
          const m = await build(kind, locale);
          expect(m.html).toContain(`<html lang="${locale}" dir="${DIR[locale]}">`);
          expect(m.html).not.toContain(`dir="${OTHER[locale]}"`);
          expect(m.to).toBe(TO);
        });

        it("takes its sentences from the translation file of that language", async () => {
          const m = await build(kind, locale);
          const t = messages[locale].email;
          expect(m.subject).toBe(t[kind].subject);
          expect(decode(m.html)).toContain(t[kind].body);
          expect(m.text).toContain(t[kind].body);
          expect(m.text).toContain(t.notRequested);
          expect(m.text).toContain(messages[locale].common.appName);
          // No sentence of the other language leaks in.
          const other = messages[locale === "ar" ? "en" : "ar"].email;
          expect(m.text).not.toContain(other[kind].body);
          expect(m.subject).not.toBe(other[kind].subject);
        });

        it("has a plain-text copy with no markup", async () => {
          const m = await build(kind, locale);
          expect(m.text.length).toBeGreaterThan(40);
          expect(m.text).not.toMatch(/<\/?[a-z][^>]*>/i);
        });
      });
    }

    it(`the confirm and reset links of the ${locale} emails carry the right prefix and the full link in plain text`, async () => {
      const prefix = locale === "ar" ? "" : "/en";
      const confirm = await build("confirm", locale);
      const reset = await build("reset", locale);
      expect(confirm.text).toContain(`${BASE}${prefix}/confirm-email?token=${TOKEN}`);
      expect(reset.text).toContain(`${BASE}${prefix}/reset-password?token=${TOKEN}`);
      if (locale === "ar") {
        expect(confirm.text).not.toContain("/ar/");
        expect(reset.text).not.toContain("/ar/");
        expect(confirm.text).not.toContain("/en/");
      } else {
        expect(confirm.text).toContain(`${BASE}/en/confirm-email`);
        expect(reset.text).toContain(`${BASE}/en/reset-password`);
      }
    });

    it(`the "password changed" email in ${locale} has no link and no password`, async () => {
      const m = await build("changed", locale);
      expect(m.html).not.toContain("<a ");
      expect(m.text).not.toMatch(/https?:\/\//);
      expect(m.text).not.toContain("token=");
    });
  }

  it("the Arabic link never starts with /ar and the English link always starts with /en", () => {
    expect(new URL(confirmEmailLink(BASE, "ar", TOKEN)).pathname).toBe("/confirm-email");
    expect(new URL(resetPasswordLink(BASE, "ar", TOKEN)).pathname).toBe("/reset-password");
    expect(new URL(confirmEmailLink(BASE, "en", TOKEN)).pathname).toBe("/en/confirm-email");
    expect(new URL(resetPasswordLink(BASE, "en", TOKEN)).pathname).toBe("/en/reset-password");
    expect(confirmEmailLink(`${BASE}/`, "en", TOKEN)).toBe(`${BASE}/en/confirm-email?token=${TOKEN}`);
  });

  it("the language follows the locale it is asked for, and the two languages differ", async () => {
    for (const kind of KINDS) {
      const a = await build(kind, "ar");
      const e = await build(kind, "en");
      expect(a.subject).not.toBe(e.subject);
      expect(a.html).not.toBe(e.html);
    }
  });
});
