import { readFileSync } from "node:fs";
import { expect as baseExpect, type Page } from "@playwright/test";

/**
 * Helpers for the sign-in screen, shared by the US2 e2e specs. Chromium only. Passwords are passed in from memory and
 * never logged.
 */
export const expect = baseExpect.configure({ timeout: 15_000 });

// The translation files, read as text (the JSON import form differs between Node versions).
export type Messages = typeof import("../../../messages/en.json");
const load = (l: string) => JSON.parse(readFileSync(`messages/${l}.json`, "utf8")) as Messages;
export const ar = load("ar");
export const en = load("en");

export const LANGS = [
  { code: "ar", prefix: "", m: ar },
  { code: "en", prefix: "/en", m: en },
] as const;

/** A real sign-in talks to the Supabase project, and the first call makes the dev server compile the action. */
export const SLOW = { timeout: 30_000 };

/** The mobile number the way a person types it: 01XXXXXXXXX. */
export const typed = (normalised: string) => `0${normalised.replace(/^\+20/, "")}`;

/** Western digits to Arabic-Indic digits. */
export const arabicDigits = (value: string) => value.replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);

/** The text of the pause message for a wait of `minutes`, in the language of `m`. */
export function pausedText(m: Messages, minutes: number): string {
  return m.auth.paused.replace("{wait}", m.auth.waitMinutes.replace("{minutes}", String(minutes)));
}

export async function openSignIn(page: Page, prefix: string, query = ""): Promise<void> {
  await page.goto(`${prefix}/sign-in${query}`);
  // Until the page script is attached the button is disabled and nothing typed would be kept.
  await expect(page.locator('form[data-ready="true"]')).toBeVisible();
}

export async function fillSignIn(page: Page, m: Messages, identifier: string, password: string, options: { keep?: boolean } = {}): Promise<void> {
  await page.getByLabel(m.auth.fields.identifier, { exact: true }).fill(identifier);
  await page.getByLabel(m.auth.fields.password, { exact: true }).fill(password);
  const box = page.locator('input[name="keepSignedIn"]');
  if ((await box.isChecked()) !== Boolean(options.keep)) {
    // The real input is visually hidden; a person taps the box drawn next to it.
    await page.locator('input[name="keepSignedIn"] + span').click();
  }
}

export const submitSignIn = (page: Page, m: Messages) => page.getByRole("button", { name: m.auth.signIn.submit, exact: true }).click();

/** Opens the screen, fills it, presses the button. */
export async function signInViaScreen(
  page: Page,
  m: Messages,
  prefix: string,
  identifier: string,
  password: string,
  options: { keep?: boolean; query?: string } = {},
): Promise<void> {
  await openSignIn(page, prefix, options.query ?? "");
  await fillSignIn(page, m, identifier, password, options);
  await submitSignIn(page, m);
}

/** The product's own alerts (not the framework's hidden route announcer, which is also role="alert"). */
export const alertBox = (page: Page) => page.locator('[role="alert"][data-tone]');
