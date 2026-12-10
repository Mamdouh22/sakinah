import { readFileSync } from "node:fs";
import { expect as baseExpect, test, type Page } from "@playwright/test";
import {
  authEnvIsComplete,
  authSkipReason,
  clearSignUpLimits,
  createTestAccount,
  randomMobile,
  randomPassword,
  randomTestEmail,
} from "./support/accounts";
import { linkIn, waitForMessage } from "./support/mailbox";
import { PUBLISHABLE_SKIP, publishableKeyAvailable, sessionCookies, signInResult } from "./support/session";
import { hasHorizontalOverflow } from "./helpers";

/**
 * Quickstart flows 1 to 3 and 15 (US1): sign up and confirm, validation messages, already registered, and the confirm
 * link while signed in as someone else. Chromium only. Needs a complete .env.local (the tests skip with a message
 * naming the missing variables otherwise). Test accounts are e2e-*@example.test and are removed by the global teardown.
 */
// Server actions here call the Supabase project, and the dev server compiles them on first use, so waits are longer than the 5 s default.
const expect = baseExpect.configure({ timeout: 15_000 });

test.skip(!authEnvIsComplete(), authSkipReason());

// The translation files, read as text (the JSON import form differs between Node versions).
type Tree = typeof import("../../messages/en.json");
const load = (l: string) => JSON.parse(readFileSync(`messages/${l}.json`, "utf8")) as Tree;
const ar = load("ar");
const en = load("en");

const LANGS = [
  { code: "ar", prefix: "", m: ar },
  { code: "en", prefix: "/en", m: en },
] as const;
type Messages = Tree;

test.beforeEach(async () => {
  await clearSignUpLimits();
});

/** The mobile number the way a person types it: 01XXXXXXXXX. */
const typed = (normalised: string) => `0${normalised.replace(/^\+20/, "")}`;

async function fillForm(
  page: Page,
  m: Messages,
  v: { name?: string; email?: string; mobile?: string; password?: string; confirm?: string; terms?: boolean },
) {
  const f = m.auth.fields;
  // Wait until the page script is attached: before that the submit button is disabled and nothing typed would be kept.
  await expect(page.locator('form[data-ready="true"]')).toBeVisible();
  await page.getByLabel(f.fullName, { exact: true }).fill(v.name ?? "Mona Ali");
  await page.getByLabel(f.email, { exact: true }).fill(v.email ?? "");
  await page.getByLabel(f.mobile, { exact: true }).fill(v.mobile ?? "");
  await page.getByLabel(f.password, { exact: true }).fill(v.password ?? "");
  await page.getByLabel(f.passwordConfirm, { exact: true }).fill(v.confirm ?? v.password ?? "");
  if (v.terms !== false) {
    // The real input is visually hidden; a person taps the box drawn next to it.
    await page.locator('input[name="acceptTerms"] + span').click();
    await expect(page.getByRole("checkbox")).toBeChecked();
  }
}

// A real sign-up talks to the Supabase project and, on the first call, makes the dev server compile the action.
const SLOW = { timeout: 30_000 };

const submit = (page: Page, m: Messages) => page.getByRole("button", { name: m.auth.signUp.submit, exact: true }).click();

for (const { code, prefix, m } of LANGS) {
  test.describe(`sign up and confirm (${code})`, () => {
    test.use({ viewport: { width: 360, height: 800 } });

    test(`flow 1: sign up, read the email, open the link, press Confirm email (${code})`, async ({ page, request }) => {
      const email = randomTestEmail("client");
      const password = randomPassword();
      await page.goto(`${prefix}/sign-up`);
      expect(await hasHorizontalOverflow(page)).toBe(false);
      await fillForm(page, m, { email, mobile: typed(randomMobile()), password });
      const started = new Date().toISOString();
      await submit(page, m);

      // "Check your email" with the address from page state.
      await expect(page).toHaveURL(new RegExp(`${prefix}/sign-up/check-email$`), SLOW);
      expect(page.url()).not.toContain(encodeURIComponent(email));
      await expect(page.getByText(email)).toBeVisible();
      expect(await hasHorizontalOverflow(page)).toBe(false);

      // The email: the language of the page, the link built with the locale-prefix rule.
      const message = await waitForMessage(request, email, { after: started });
      expect(message.subject).toBe(m.email.confirm.subject);
      const link = linkIn(message);
      expect(new URL(link).pathname).toBe(`${prefix}/confirm-email`);

      // The link opens a page; opening it does not use it up. Then the button confirms.
      await page.goto(link);
      await expect(page.getByRole("heading", { name: m.auth.confirm.title })).toBeVisible();
      await page.goto(link);
      await page.getByTestId("confirm-email-button").click();
      await page.waitForURL(new RegExp(`${prefix}/sign-in\\?notice=confirmed$`));

      // Single use: the same link is now no longer valid.
      await page.goto(link);
      await expect(page.getByRole("heading", { name: m.auth.linkInvalidPage.title })).toBeVisible();
    });
  });
}

test("a password typed in Arabic-Indic digits is stored in Western digits", async ({ page, request }) => {
  test.skip(!publishableKeyAvailable(), PUBLISHABLE_SKIP);
  const email = randomTestEmail("client");
  await page.goto("/sign-up");
  await fillForm(page, ar, { email, mobile: typed(randomMobile()), password: "Abcdefg١٢٣" });
  const started = new Date().toISOString();
  await submit(page, ar);
  await expect(page).toHaveURL(/\/sign-up\/check-email$/, SLOW);

  // Before confirming, only the CORRECT password gives "email not confirmed" (R-04): the Western-digit form is the stored one.
  expect(await signInResult(email, "Abcdefg123")).toBe("email_not_confirmed");
  expect(await signInResult(email, "Abcdefg456")).toBe("invalid_credentials");

  const link = linkIn(await waitForMessage(request, email, { after: started }));
  await page.goto(link);
  await page.getByTestId("confirm-email-button").click();
  await page.waitForURL(/sign-in\?notice=confirmed$/);
  expect(await signInResult(email, "Abcdefg123")).toBe("ok");
});

for (const { code, prefix, m } of LANGS) {
  test(`flow 2: each missing or wrong detail shows its own message under its field (${code})`, async ({ page }) => {
    await page.goto(`${prefix}/sign-up`);
    await submit(page, m);
    await expect(page).toHaveURL(new RegExp(`${prefix}/sign-up$`));
    // Empty form: "required" under name, email, mobile, password, confirmation, and the terms message.
    await expect(page.getByText(m.validation.required, { exact: true })).toHaveCount(5);
    await expect(page.getByText(m.validation.terms.required)).toBeVisible();

    await fillForm(page, m, { name: "Mona", email: "not-an-email", mobile: "12345", password: "short", confirm: "different", terms: false });
    await expect(page.getByText(m.validation.name.twoWords)).toBeVisible();
    await expect(page.getByText(m.validation.email.invalid)).toBeVisible();
    await expect(page.getByText(m.validation.mobile.invalid)).toBeVisible();
    await expect(page.getByText(m.validation.password.tooShort)).toBeVisible();
    await expect(page.getByText(m.validation.password.mismatch)).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${prefix}/sign-up$`));
  });

  test(`flow 2: missing mobile alone is refused and nothing is sent (${code})`, async ({ page, request }) => {
    const email = randomTestEmail("client");
    await page.goto(`${prefix}/sign-up`);
    await fillForm(page, m, { email, mobile: "", password: randomPassword() });
    await submit(page, m);
    await expect(page.getByText(m.validation.required, { exact: true })).toHaveCount(1);
    await expect(page).toHaveURL(new RegExp(`${prefix}/sign-up$`));
    await page.waitForTimeout(500);
    const response = await request.get(`/api/dev/mailbox?to=${encodeURIComponent(email)}`);
    expect(response.status()).toBe(404);
  });
}

for (const { code, prefix, m } of LANGS) {
  test(`flow 3: already registered email and mobile, with sign in, reset and resend links (${code})`, async ({ page }) => {
    const existing = await createTestAccount("client");
    await page.goto(`${prefix}/sign-up`);
    const links = m.auth.actions;

    // Email clash: message under the field and the alert with its links. The alert always offers the resend control: the
    // sign-up answer must not reveal whether the other account is confirmed, and the resend answer is neutral anyway.
    await fillForm(page, m, { email: existing.email.toUpperCase(), mobile: typed(randomMobile()), password: randomPassword() });
    await submit(page, m);
    await expect(page.getByText(m.auth.emailTaken)).toHaveCount(2); // under the field and in the alert
    const alertLinks = page.locator("[data-alert-links]");
    await expect(alertLinks.getByRole("link", { name: links.signIn })).toBeVisible();
    await expect(alertLinks.getByRole("link", { name: links.resetPassword })).toBeVisible();
    await expect(alertLinks.getByRole("button", { name: m.auth.resendConfirmation })).toBeVisible();

    // Mobile clash only (the email is changed to a free one).
    await page.getByLabel(m.auth.fields.email, { exact: true }).fill(randomTestEmail("client"));
    await page.getByLabel(m.auth.fields.mobile, { exact: true }).fill(typed(existing.mobile));
    await submit(page, m);
    await expect(page.getByText(m.auth.mobileTaken)).toHaveCount(2);
    await expect(page.getByText(m.auth.emailTaken)).toHaveCount(0);

    // Both: each code on its own field.
    await page.getByLabel(m.auth.fields.email, { exact: true }).fill(existing.email);
    await submit(page, m);
    await expect(page.getByText(m.auth.mobileTaken).first()).toBeVisible();
    await expect(page.getByText(m.auth.emailTaken).first()).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${prefix}/sign-up$`));
  });
}

test("flow 3: the resend control answers neutrally for an account that is still unconfirmed", async ({ page, context }) => {
  const email = randomTestEmail("client");
  const mobile = typed(randomMobile());
  await page.goto("/en/sign-up");
  await fillForm(page, en, { email, mobile, password: randomPassword() });
  await submit(page, en);
  await expect(page).toHaveURL(/check-email$/, SLOW);

  const second = await context.newPage();
  await second.goto("/en/sign-up");
  await fillForm(second, en, { email, mobile: typed(randomMobile()), password: randomPassword() });
  await submit(second, en);
  await expect(second.getByText(en.auth.emailTaken)).toHaveCount(2);
  await second.getByRole("button", { name: en.auth.resendConfirmation }).click();
  // One email per minute: right after sign-up the answer is the cooldown, otherwise the neutral "sent" answer.
  await expect(second.getByText(new RegExp(`${en.auth.cooldown}|${en.auth.confirmationResent}`.replace(/[.]/g, "\\.")))).toBeVisible();
});

test.describe("while signed in as another account (FR-030a)", () => {
  test.skip(!publishableKeyAvailable(), PUBLISHABLE_SKIP);

  test("the confirm link confirms the right account and leaves the signed-in session unchanged", async ({ page, context, baseURL, request }) => {
    // Account A signs up in a browser that is not signed in.
    const emailA = randomTestEmail("client");
    const passwordA = randomPassword();
    await page.goto("/en/sign-up");
    await fillForm(page, en, { email: emailA, mobile: typed(randomMobile()), password: passwordA });
    const started = new Date().toISOString();
    await submit(page, en);
    await expect(page).toHaveURL(/check-email$/, SLOW);
    const link = linkIn(await waitForMessage(request, emailA, { after: started }));

    // Then the browser holds the session of another account B.
    const b = await createTestAccount("client");
    const cookies = await sessionCookies(b.email, b.password, baseURL ?? "http://localhost:3000");
    await context.addCookies(cookies);
    const before = (await context.cookies()).filter((c) => c.name.startsWith("sb-")).map((c) => `${c.name}=${c.value}`).sort();
    expect(before.length).toBeGreaterThan(0);

    await page.goto(link);
    await expect(page.getByRole("heading", { name: en.auth.confirm.title })).toBeVisible(); // not redirected
    await page.getByTestId("confirm-email-button").click();
    await page.waitForURL(/\/en\/sign-in\?notice=confirmed$/);

    expect(await signInResult(emailA, passwordA)).toBe("ok"); // A is confirmed
    const after = (await context.cookies()).filter((c) => c.name.startsWith("sb-")).map((c) => `${c.name}=${c.value}`).sort();
    expect(after).toEqual(before); // B's session is untouched
  });

  test("a signed-in visitor opening sign-up is sent to their own area", async ({ page, context, baseURL }) => {
    const b = await createTestAccount("client");
    await context.addCookies(await sessionCookies(b.email, b.password, baseURL ?? "http://localhost:3000"));
    await page.goto("/sign-up");
    await expect(page).toHaveURL(/\/client\/next-session$/);
    await page.goto("/en/sign-up");
    await expect(page).toHaveURL(/\/en\/client\/next-session$/);
  });
});
