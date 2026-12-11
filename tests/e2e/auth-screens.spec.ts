import AxeBuilder from "@axe-core/playwright";
import { test, type Page, type Response } from "@playwright/test";
import {
  authEnvIsComplete,
  authSkipReason,
  clearResetLimits,
  clearSignInLimits,
  clearSignUpLimits,
  createTestAccount,
  randomMobile,
  randomPassword,
  randomTestEmail,
} from "./support/accounts";
import { linkIn, waitForMessage } from "./support/mailbox";
import { signInContext } from "./support/session";
import { LANGS, SLOW, expect, typed, type Messages } from "./support/sign-in-ui";
import { VIEWPORTS, hasHorizontalOverflow } from "./helpers";

/**
 * Quickstart: every auth screen and the three landing pages at 360, 768 and 1280, in Arabic and English (US4, T074, G35 to
 * G39, FR-032, FR-038). Chromium only. Needs a complete .env.local (skips with a message otherwise). Test accounts are
 * e2e-*@example.test and are removed by the global teardown. Serial: the tests ask for sign-up and reset emails from one
 * address, so they must not run side by side.
 *
 * What each screen is held to: no sideways scroll, `lang` and `dir` of the language, typed email, mobile and password
 * values left to right inside a right-to-left page, every control at least 44px, every field labelled, axe with no
 * serious or critical finding, no link to /admin from a public screen, and the cache and referrer headers.
 */
test.describe.configure({ mode: "serial", timeout: 300_000 });
test.skip(!authEnvIsComplete(), authSkipReason());

const BASE = "http://localhost:3000";
const DIRECTION = { ar: "rtl", en: "ltr" } as const;

test.beforeEach(async () => {
  await clearSignUpLimits();
  await clearResetLimits();
  await clearSignInLimits();
});

type Lang = (typeof LANGS)[number];

/** The words the browser console and the page text must never hold (FR-038). */
type Secrets = { values: string[] };

async function fillSignUp(page: Page, m: Messages, v: { email: string; mobile: string; password: string }) {
  const f = m.auth.fields;
  await expect(page.locator('form[data-ready="true"]')).toBeVisible();
  await page.getByLabel(f.fullName, { exact: true }).fill("Mona Ali");
  await page.getByLabel(f.email, { exact: true }).fill(v.email);
  await page.getByLabel(f.mobile, { exact: true }).fill(typed(v.mobile));
  await page.getByLabel(f.password, { exact: true }).fill(v.password);
  await page.getByLabel(f.passwordConfirm, { exact: true }).fill(v.password);
  // The real input is visually hidden; a person taps the box drawn next to it.
  await page.locator('input[name="acceptTerms"] + span').click();
  await expect(page.getByRole("checkbox")).toBeChecked();
}

/** Signs up through the screen and ends on "check your email". Returns the new account's address and the confirm link. */
async function signUpThroughScreen(page: Page, request: import("@playwright/test").APIRequestContext, lang: Lang, password: string) {
  const email = randomTestEmail("client");
  await page.goto(`${lang.prefix}/sign-up`);
  await fillSignUp(page, lang.m, { email, mobile: randomMobile(), password });
  const started = new Date().toISOString();
  await page.getByRole("button", { name: lang.m.auth.signUp.submit, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${lang.prefix}/sign-up/check-email$`), SLOW);
  const link = linkIn(await waitForMessage(request, email, { after: started }));
  return { email, link };
}

/** Asks for a reset email through the forgot-password screen and returns the link in it. */
async function resetLinkThroughScreen(page: Page, request: import("@playwright/test").APIRequestContext, lang: Lang, email: string) {
  await page.goto(`${lang.prefix}/forgot-password`);
  await expect(page.locator('form[data-ready="true"]')).toBeVisible();
  await page.getByLabel(lang.m.auth.fields.identifier, { exact: true }).fill(email);
  const started = new Date().toISOString();
  await page.getByRole("button", { name: lang.m.auth.forgot.submit, exact: true }).click();
  await expect(page.getByText(lang.m.auth.resetSent)).toBeVisible(SLOW);
  return linkIn(await waitForMessage(request, email, { after: started }));
}

type Finding = string;

/** All the checks of one screen. Returns readable findings; the caller asserts the list is empty. */
async function audit(page: Page, lang: Lang, response: Response | null, expectations: { tokenPage?: boolean; noStore?: boolean; publicScreen?: boolean }): Promise<Finding[]> {
  const out: Finding[] = [];
  await page.waitForLoadState("networkidle").catch(() => {});

  if (await hasHorizontalOverflow(page)) out.push("horizontal scroll");

  const root = await page.evaluate(() => ({ lang: document.documentElement.lang, dir: document.documentElement.dir }));
  if (root.lang !== lang.code) out.push(`html lang is "${root.lang}"`);
  if (root.dir !== DIRECTION[lang.code]) out.push(`html dir is "${root.dir}"`);

  const dom = await page.evaluate(() => {
    const small: string[] = [];
    const unlabelled: string[] = [];
    const wrongDirection: string[] = [];
    const adminLinks: string[] = [];
    let controls = 0;
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && !el.closest("[hidden]");
    };
    const name = (el: Element) => `${el.tagName.toLowerCase()}${el.getAttribute("name") ? `[name=${el.getAttribute("name")}]` : ""}${el.getAttribute("data-testid") ? `[${el.getAttribute("data-testid")}]` : ""}`;

    for (const el of document.querySelectorAll<HTMLElement>("button, a[href], input:not([type=hidden]), select, textarea, [role=button]")) {
      if (el.classList.contains("sr-only")) continue;
      const input = el instanceof HTMLInputElement ? el : null;
      // A checkbox or radio is drawn as a box beside the real (visually hidden) input: the tappable area is its label.
      const target = input && (input.type === "checkbox" || input.type === "radio") ? (input.closest("label") ?? input) : el;
      if (!visible(target) && !(input && (input.type === "checkbox" || input.type === "radio"))) continue;
      const r = target.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      controls++;
      if (r.width < 43.5 || r.height < 43.5) small.push(`${name(el)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }

    for (const el of document.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input:not([type=hidden]), select, textarea")) {
      if (!visible(el) && !(el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio"))) continue;
      const hasName = (el.labels && el.labels.length > 0) || el.getAttribute("aria-label") || el.getAttribute("aria-labelledby");
      if (!hasName) unlabelled.push(name(el));
    }

    // Typed values stay left to right whatever the page direction.
    for (const el of document.querySelectorAll<HTMLInputElement>('input[type="email"], input[type="password"], input[type="tel"], input[name="email"], input[name="mobile"], input[name="identifier"], input[name*="assword"]')) {
      if (!visible(el)) continue;
      if (getComputedStyle(el).direction !== "ltr") wrongDirection.push(name(el));
    }

    for (const a of document.querySelectorAll<HTMLAnchorElement>("a[href]")) {
      const href = a.getAttribute("href") ?? "";
      if (/(^|\/)admin(\/|\?|#|$)/.test(href)) adminLinks.push(href);
    }
    return { small, unlabelled, wrongDirection, adminLinks, controls };
  });
  // A screen with nothing to measure would pass every check below without proving anything.
  if (dom.controls < 2) out.push(`only ${dom.controls} control(s) were measured`);
  if (dom.small.length) out.push(`targets under 44px: ${dom.small.join(", ")}`);
  if (dom.unlabelled.length) out.push(`fields without a label: ${dom.unlabelled.join(", ")}`);
  if (dom.wrongDirection.length) out.push(`typed values not left to right: ${dom.wrongDirection.join(", ")}`);
  if (expectations.publicScreen && dom.adminLinks.length) out.push(`public screen links to /admin: ${dom.adminLinks.join(", ")}`);

  const axe = await new AxeBuilder({ page }).analyze();
  for (const v of axe.violations.filter((x) => x.impact === "serious" || x.impact === "critical")) {
    out.push(`axe ${v.impact} ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
  }

  if (response) {
    const headers = response.headers();
    if (expectations.noStore && !(headers["cache-control"] ?? "").includes("no-store")) out.push(`Cache-Control is "${headers["cache-control"] ?? ""}"`);
    if (expectations.tokenPage && headers["referrer-policy"] !== "no-referrer") out.push(`Referrer-Policy is "${headers["referrer-policy"] ?? ""}"`);
  }
  return out;
}

async function secretsInText(page: Page, secrets: Secrets): Promise<string[]> {
  const text = await page.evaluate(() => document.body.innerText + "\n" + document.documentElement.outerHTML.replace(/<script[\s\S]*?<\/script>/g, ""));
  return secrets.values.filter((s) => s && text.includes(s));
}

for (const lang of LANGS) {
  test.describe(`screens (${lang.code})`, () => {
    let confirmLink = "";
    let resetLink = "";
    const checkEmailFindings: Finding[] = [];

    test(`prepare: a real sign-up and reset request give the link pages their tokens, and the check-email screen is audited at all three widths (${lang.code})`, async ({ page, request }) => {
      const signedUp = await signUpThroughScreen(page, request, lang, randomPassword());
      confirmLink = signedUp.link;

      // The "check your email" screen exists only right after a sign-up, so it is audited here at the three widths.
      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await expect(page.getByText(signedUp.email)).toBeVisible();
        const findings = await audit(page, lang, null, { publicScreen: true });
        checkEmailFindings.push(...findings.map((f) => `check-email @${vp.name}: ${f}`));
      }

      const account = await createTestAccount("client", { fullName: "Mona Ali", language: lang.code });
      resetLink = await resetLinkThroughScreen(page, request, lang, account.email);
      expect(confirmLink).toContain("/confirm-email?token=");
      expect(resetLink).toContain("/reset-password?token=");
      expect(checkEmailFindings).toEqual([]);
    });

    for (const vp of VIEWPORTS) {
      test(`every screen at ${vp.name} in ${lang.code}`, async ({ browser }) => {
        const findings: Finding[] = [];
        const context = await browser.newContext({ baseURL: BASE, viewport: { width: vp.width, height: vp.height } });
        const page = await context.newPage();

        const consoleLines: string[] = [];
        page.on("console", (message) => consoleLines.push(message.text()));
        page.on("pageerror", (error) => consoleLines.push(String(error)));

        const token = (link: string) => new URL(link).searchParams.get("token") ?? "";
        const secrets: Secrets = { values: [token(confirmLink), token(resetLink), confirmLink, resetLink] };

        // Public screens: signed out.
        const publicScreens: { label: string; url: string; tokenPage?: boolean; noStore?: boolean; ready?: string }[] = [
          { label: "sign-up", url: `${lang.prefix}/sign-up`, noStore: true, ready: 'form[data-ready="true"]' },
          { label: "sign-in", url: `${lang.prefix}/sign-in`, noStore: true, ready: 'form[data-ready="true"]' },
          { label: "forgot-password", url: `${lang.prefix}/forgot-password`, noStore: true, ready: 'form[data-ready="true"]' },
          { label: "terms", url: `${lang.prefix}/terms` },
          { label: "privacy", url: `${lang.prefix}/privacy` },
          { label: "confirm-email", url: new URL(confirmLink).pathname + new URL(confirmLink).search, tokenPage: true, noStore: true, ready: '[data-testid="confirm-email-button"]' },
          { label: "reset-password", url: new URL(resetLink).pathname + new URL(resetLink).search, tokenPage: true, noStore: true, ready: '[data-testid="reset-form"]' },
          { label: "confirm-email link invalid", url: `${lang.prefix}/confirm-email?token=not-a-real-token`, tokenPage: true, noStore: true, ready: '[data-testid="link-invalid"]' },
          { label: "reset-password link invalid", url: `${lang.prefix}/reset-password?token=not-a-real-token`, tokenPage: true, noStore: true, ready: '[data-testid="link-invalid"]' },
        ];
        for (const screen of publicScreens) {
          const response = await page.goto(screen.url);
          if (screen.ready) await expect(page.locator(screen.ready).first()).toBeVisible();
          const found = await audit(page, lang, response, { tokenPage: screen.tokenPage, noStore: screen.noStore, publicScreen: true });
          findings.push(...found.map((f) => `${screen.label}: ${f}`));
          const leaked = await secretsInText(page, secrets);
          if (leaked.length) findings.push(`${screen.label}: a token is shown in the page`);
        }

        // The three landing pages, each as its own role.
        for (const role of ["client", "professional", "admin"] as const) {
          const account = await createTestAccount(role, { fullName: "Mona Ali", language: lang.code });
          const roleContext = await browser.newContext({ baseURL: BASE, viewport: { width: vp.width, height: vp.height } });
          await signInContext(roleContext, account, BASE);
          const rolePage = await roleContext.newPage();
          const landing = { client: "/client/next-session", professional: "/pro/calendar", admin: "/admin" }[role];
          const response = await rolePage.goto(`${lang.prefix}${landing}`);
          await expect(rolePage.locator("main")).toBeVisible();
          const found = await audit(rolePage, lang, response, { noStore: true });
          findings.push(...found.map((f) => `landing ${role}: ${f}`));
          await roleContext.close();
        }

        // Nothing sensitive reached the browser console.
        for (const line of consoleLines) {
          for (const s of secrets.values) if (s && line.includes(s)) findings.push("a token reached the browser console");
        }
        await context.close();
        expect(findings).toEqual([]);
      });
    }

    test(`while the confirm and reset flows run, the console and the page text never hold the password, the token or the link (${lang.code}, FR-038)`, async ({ page, request }) => {
      const consoleLines: string[] = [];
      page.on("console", (message) => consoleLines.push(message.text()));
      page.on("pageerror", (error) => consoleLines.push(String(error)));

      const password = randomPassword();
      const newPassword = randomPassword();
      const { email, link } = await signUpThroughScreen(page, request, lang, password);
      const secrets: Secrets = { values: [password, newPassword, link, new URL(link).searchParams.get("token") ?? ""] };
      expect(await secretsInText(page, secrets)).toEqual([]);

      // Confirm: open the link, press the button.
      await page.goto(link);
      await expect(page.getByTestId("confirm-email-button")).toBeVisible();
      expect(await secretsInText(page, { values: [password, newPassword] })).toEqual([]);
      expect((await page.evaluate(() => document.body.innerText)).includes(secrets.values[3])).toBe(false);
      await page.getByTestId("confirm-email-button").click();
      await page.waitForURL(new RegExp(`${lang.prefix}/sign-in\\?notice=confirmed$`), SLOW);
      expect(await secretsInText(page, secrets)).toEqual([]);

      // Reset: ask, open the link, save a new password.
      const resetLink = await resetLinkThroughScreen(page, request, lang, email);
      const resetToken = new URL(resetLink).searchParams.get("token") ?? "";
      secrets.values.push(resetLink, resetToken);
      await page.goto(resetLink);
      await expect(page.locator('[data-testid="reset-form"][data-ready="true"]')).toBeVisible();
      expect(await secretsInText(page, secrets)).toEqual([]);
      await page.getByLabel(lang.m.auth.fields.newPassword, { exact: true }).fill(newPassword);
      await page.getByLabel(lang.m.auth.fields.newPasswordConfirm, { exact: true }).fill(newPassword);
      await page.getByTestId("reset-submit").click();
      await page.waitForURL(new RegExp(`${lang.prefix}/sign-in\\?notice=passwordSaved$`), SLOW);
      expect(await secretsInText(page, secrets)).toEqual([]);
      expect(page.url()).not.toContain(newPassword);

      const leakedLines = consoleLines.filter((line) => secrets.values.some((s) => s && line.includes(s)));
      expect(leakedLines).toEqual([]);
    });
  });
}

test("the auth and token pages send the cache and referrer headers in both languages (FR-038, R-15)", async ({ request }) => {
  for (const { prefix } of LANGS) {
    for (const path of ["/sign-in", "/sign-up", "/forgot-password", "/confirm-email?token=x", "/reset-password?token=x"]) {
      const response = await request.get(`${prefix}${path}`);
      expect(response.headers()["cache-control"], `${prefix}${path}`).toContain("no-store");
    }
    for (const path of ["/confirm-email?token=x", "/reset-password?token=x"]) {
      const response = await request.get(`${prefix}${path}`);
      expect(response.headers()["referrer-policy"], `${prefix}${path}`).toBe("no-referrer");
    }
  }
});
