import { test, expect as baseExpect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readdir } from "node:fs/promises";
import { connectTestDatabase } from "../../src/lib/db/test-target";
import { clearSignInLimits, clearSignUpLimits, createTestAccount, randomMobile, randomPassword, randomTestEmail, seedAppSession } from "./support/accounts";
import { sessionCookiesWithId } from "./support/session";
import { fillSignIn, submitSignIn } from "./support/sign-in-ui";
import { linkIn, waitForMessage } from "./support/mailbox";
import { reservationFixture, bookingDb } from "../unit/booking/fixtures";
import type { BookingHarness } from "../unit/booking/harness";
import { cairoDay, cairoWallClockToUtc, shiftDays, weekOf } from "../../src/lib/time";
import { LOCALES, VIEWPORTS, hasHorizontalOverflow, bookingKeyboardAndDigits } from "./helpers";
import ar from "../../messages/ar.json" with { type: "json" };
import en from "../../messages/en.json" with { type: "json" };

test.describe.configure({ mode: "serial" });
const expect = baseExpect.configure({ timeout: 30_000 });
test.beforeEach(async () => { await clearSignUpLimits(); await clearSignInLimits(); });
const messages = (locale: string) => locale === "ar" ? ar : en;
const prefix = (locale: string) => locale === "en" ? "/en" : "";
async function fixture() {
  const sql = await connectTestDatabase(process.env);
  try {
    bookingDb(sql);
    const f = await reservationFixture({ sql } as BookingHarness), day = shiftDays(cairoDay(new Date()), 2);
    const startsAt = cairoWallClockToUtc(day, 12, 0).toISOString();
    const week = Math.floor((Date.parse(`${day.key}T12:00Z`) - Date.parse(`${weekOf(new Date())[0].key}T12:00Z`)) / (7 * 86400000));
    await sql`update availability_slots set starts_at=${startsAt} where id=${f.slotId}`;
    await sql`insert into weekly_days_off (professional_id, weekdays) values (${f.professionalId}, ARRAY[]::smallint[])`;
    return { professionalId: f.professionalId, slotId: f.slotId, startsAt, week, day: day.key };
  } finally { await sql.end({ timeout: 5 }); }
}
async function select(page: Page, locale: string, f: Awaited<ReturnType<typeof fixture>>) {
  await page.goto(`${prefix(locale)}/professionals/${f.professionalId}/slots?week=${f.week}&day=${f.day}&slot=${f.slotId}`);
  await page.getByRole("button", { name: messages(locale).reservation.continue, exact: true }).click();
  await expect(page).toHaveURL(/\/reserve\?attempt=/);
  await expect(page.getByRole("heading", { name: messages(locale).reservation.title, exact: true })).toBeVisible();
  return new URL(page.url()).searchParams.get("attempt")!;
}
async function guest(page: Page, locale: string, email: string, mobile: string) {
  const t = messages(locale).reservation;
  await expect(page.locator('form button[type="submit"]')).toBeEnabled();
  for (const [name, value] of [[t.name, "Synthetic Client"], [t.mobile, mobile], [t.email, email]]) await page.getByRole("textbox", { name, exact: false }).fill(value);
  for (const name of [t.policyTick, t.consentTick]) { const box = page.getByRole("checkbox", { name, exact: true }); await box.focus(); await box.press("Space"); }
  await page.getByRole("button", { name: t.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/reserve\/summary\/[a-f0-9-]+$/);
  return { url: page.url(), reference: await page.getByTestId("reference").textContent(), cutoff: await page.getByTestId("cutoff").textContent() };
}
async function signup(page: Page, locale: string, email: string, mobile: string, password: string) {
  const t = messages(locale).auth;
  await expect(page.locator('form[data-ready="true"]')).toBeVisible();
  for (const [name, value] of [[t.fields.fullName, "Synthetic Client"], [t.fields.email, email], [t.fields.mobile, mobile], [t.fields.password, password], [t.fields.passwordConfirm, password]]) await page.getByLabel(name, { exact: true }).fill(value);
  const box = page.getByRole("checkbox"); await box.focus(); await box.press("Space");
  await page.getByRole("button", { name: t.signUp.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/sign-up\/check-email\?booking=/);
  await expect(page.getByRole("status")).toHaveText(t.bookingNeutral);
  await accessible(page);
}
async function accessible(page: Page) {
  await bookingKeyboardAndDigits(page);
  expect(await hasHorizontalOverflow(page)).toBe(false);
  await page.locator("main").evaluate(async (element) => { await Promise.all(element.getAnimations({ subtree: true }).filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))); });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.locator('main button:visible, main a:visible, main input:not([type="checkbox"]):visible').evaluateAll((els) => els.filter((el) => { const b = el.getBoundingClientRect(); return b.width < 44 || b.height < 44; }).map((el) => el.textContent))).toEqual([]);
}
async function snapshot(slotId: string) {
  const sql = await connectTestDatabase(process.env);
  try { return (await sql`select * from bookings where original_slot_id=${slotId}`)[0]; }
  finally { await sql.end({ timeout: 5 }); }
}

for (const locale of LOCALES) for (const viewport of VIEWPORTS) {
  test(`Stage 4B guest-first signup ${locale.code} ${viewport.name}: abandonment, unconfirmed, resend, cross-device and exact attachment`, async ({ page, browser, request, baseURL }) => {
    test.setTimeout(180_000);
    const l = locale.code, m = messages(l), f = await fixture(), email = randomTestEmail("client"), mobile = randomMobile(), password = randomPassword();
    await page.setViewportSize(viewport);
    const attempt = await select(page, l, f), saved = await guest(page, l, email, mobile), before = await snapshot(f.slotId);
    await expect(page.locator("main")).not.toContainText(/booking.*email|email.*booking/i);
    await page.getByRole("button", { name: m.bookingAuth.options, exact: true }).click();
    await expect(page).toHaveURL(/\/reserve\/continue\/[a-f0-9-]+$/);
    const bridge = page.url();
    await accessible(page);
    await page.getByRole("link", { name: m.bookingAuth.signUp, exact: true }).click();
    await expect(page).toHaveURL(/\/sign-up\?booking=/);
    const signupURL = page.url();
    // Abandoning signup cannot affect the already committed guest booking.
    await page.goto(saved.url); await expect(page.getByTestId("reference")).toHaveText(saved.reference!);
    await page.goto(signupURL);
    await expect(page.locator('form[data-ready="true"]')).toBeVisible();
    await page.getByRole("button", { name: m.auth.signUp.submit, exact: true }).click();
    await expect(page.getByLabel(m.auth.fields.email, { exact: true })).toHaveAttribute("aria-invalid", "true");
    await accessible(page);
    await signup(page, l, email, mobile, password);
    const first = await waitForMessage(request, email), oldLink = linkIn(first);
    await page.goto(bridge); await page.getByRole("link", { name: m.bookingAuth.signIn, exact: true }).click();
    await expect(page.locator('form[data-ready="true"]')).toBeVisible(); await fillSignIn(page, m, email, password); await submitSignIn(page, m);
    await expect(page.locator('[role="alert"][data-tone]')).toContainText(m.auth.emailNotConfirmed);
    await accessible(page);
    await clearSignUpLimits();
    await page.getByRole("button", { name: m.auth.resendConfirmation, exact: true }).click();
    const replacement = await waitForMessage(request, email, { after: first.createdAt }), link = linkIn(replacement);
    expect(link).not.toBe(oldLink);
    const receiver = await browser.newContext({ baseURL, viewport });
    try {
      const remote = await receiver.newPage();
      await remote.goto(oldLink); await expect(remote.getByTestId("confirm-email-button")).toHaveCount(0); await accessible(remote);
      await remote.goto(link); await expect(remote.getByTestId("confirm-email-button")).toBeEnabled(); await accessible(remote); await remote.getByTestId("confirm-email-button").click();
      await expect(remote).toHaveURL(/\/sign-in\?notice=confirmed&next=/);
      expect((await receiver.cookies()).some((c) => c.name.startsWith("sb-"))).toBe(false);
      expect((await receiver.cookies()).find((c) => c.name.startsWith("sk-continuation-"))).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax" });
      await expect(remote.locator('form[data-ready="true"]')).toBeVisible(); await fillSignIn(remote, m, email, password); await submitSignIn(remote, m);
      await expect(remote).toHaveURL(/\/reserve\/continue\//);
      await accessible(remote);
      await remote.getByRole("button", { name: m.bookingAuth.attach, exact: true }).click();
      await expect(remote).toHaveURL(/\/reserve\/summary\//);
      await expect(remote.getByTestId("reference")).toHaveText(saved.reference!); await expect(remote.getByTestId("cutoff")).toHaveText(saved.cutoff!);
      await accessible(remote);
      const after = await snapshot(f.slotId);
      expect(after).toEqual({ ...before, client_account_id: after.client_account_id }); expect(after.client_account_id).toBeTruthy();
      await remote.goto(link); await expect(remote.getByTestId("confirm-email-button")).toHaveCount(0);
    } finally { await receiver.close(); }
    const sql = await connectTestDatabase(process.env);
    try {
      expect((await sql`select attempt_id from bookings where original_slot_id=${f.slotId}`)[0].attempt_id).toBe(attempt);
      expect((await sql`select state from availability_slots where id=${f.slotId}`)[0].state).toBe("held");
    } finally { await sql.end({ timeout: 5 }); }
    const files = await readdir(process.env.SAKINAH_TEST_MAILBOX_DIRECTORY!);
    expect(files.filter((name) => name.endsWith(".json")).length).toBeGreaterThanOrEqual(2);
    // Only existing confirmation messages for this signup; no booking-created message.
    const { readDevMail } = await import("../../src/lib/email/transports/dev-file");
    const ownMail = (await readDevMail(process.env.SAKINAH_TEST_MAILBOX_DIRECTORY)).filter((mail) => mail.to === email);
    expect(ownMail).toHaveLength(2); expect(ownMail.every((mail) => mail.text.includes("confirm-email?token="))).toBe(true);
  });
}

for (const locale of LOCALES) {
  test(`Stage 4B selection/sign-in return ${locale.code}: exact attempt across locales and stale selection`, async ({ page, baseURL }) => {
    test.setTimeout(180_000);
    const c = await createTestAccount("client"), l = locale.code, m = messages(l);
    for (const viewport of VIEWPORTS) {
      await page.context().clearCookies(); await clearSignInLimits(); await page.setViewportSize(viewport);
      const f = await fixture(), attempt = await select(page, l, f);
      await page.getByRole("button", { name: m.bookingAuth.signIn, exact: true }).click();
      await expect(page).toHaveURL(/\/reserve\/continue\//); const bridge = page.url();
      await page.getByRole("link", { name: m.bookingAuth.signIn, exact: true }).click();
      await expect(page.locator('form[data-ready="true"]')).toBeVisible();
      await expect(page.getByRole("link", { name: m.auth.signIn.createAccount, exact: true })).toHaveCount(0);
      await fillSignIn(page, m, c.email, c.password); await submitSignIn(page, m);
      await expect(page).toHaveURL(bridge);
      await page.getByRole("button", { name: m.bookingAuth.returnSelection, exact: true }).click();
      await expect(page).toHaveURL(`${baseURL}${prefix(l)}/reserve?attempt=${attempt}`);
      await expect(page.getByTestId("reservation-summary")).toHaveAttribute("data-starts-at", f.startsAt);
      await expect(page.getByRole("textbox", { name: m.reservation.email, exact: false })).toHaveValue(c.email);
      const otherLocale = l === "ar" ? "en" : "ar";
      await page.goto(`${prefix(otherLocale)}/reserve?attempt=${attempt}`);
      await expect(page.getByTestId("reservation-summary")).toHaveAttribute("data-starts-at", f.startsAt);
      await expect(page.getByTestId("reservation-summary")).toContainText(/500/);
      await accessible(page);
      const sql = await connectTestDatabase(process.env);
      try { await sql`delete from availability_slots where id=${f.slotId}`; }
      finally { await sql.end({ timeout: 5 }); }
      await page.reload(); await expect(page.locator('main [role="alert"]')).toHaveText(messages(otherLocale).validation.booking.unavailable);
      expect(await snapshot(f.slotId)).toBeUndefined();
    }
  });
  test(`Stage 4B neutral duplicates and wrong account ${locale.code}: specific capability and guest privacy`, async ({ page, browser, baseURL }) => {
    test.setTimeout(180_000);
    const l = locale.code, m = messages(l), account = await createTestAccount("client"), wrong = await createTestAccount("client");
    const f = await fixture(); await select(page, l, f);
    const saved = await guest(page, l, account.email, account.mobile), before = await snapshot(f.slotId);
    await page.getByRole("button", { name: m.bookingAuth.options, exact: true }).click(); await expect(page).toHaveURL(/\/reserve\/continue\//); const bridge = page.url();
    const stranger = await browser.newContext({ baseURL });
    try { const denied = await stranger.newPage(); await denied.goto(bridge); await expect(denied.locator('main [role="alert"]')).toHaveText(m.bookingAuth.refused); await denied.goto(saved.url); await expect(denied.getByTestId("reference")).toHaveCount(0); }
    finally { await stranger.close(); }
    await page.getByRole("link", { name: m.bookingAuth.signUp, exact: true }).click(); await expect(page).toHaveURL(/\/sign-up\?booking=/); const signupURL = page.url();
    await signup(page, l, account.email, randomMobile(), randomPassword());
    await clearSignUpLimits(); await page.goto(signupURL);
    await signup(page, l, randomTestEmail("client"), account.mobile, randomPassword());
    const sql = await connectTestDatabase(process.env);
    try { const [row] = await sql`select signup_account_id,confirmation_token_id from booking_continuations where id=${bridge.split("/").at(-1)!}`; expect(row).toEqual({ signup_account_id: null, confirmation_token_id: null }); }
    finally { await sql.end({ timeout: 5 }); }
    const wrongLogin = await sessionCookiesWithId(wrong.email, wrong.password, baseURL!); await seedAppSession(wrongLogin.sessionId!, wrong.id); await page.context().addCookies(wrongLogin.cookies);
    await page.goto(bridge); await page.getByRole("button", { name: m.bookingAuth.attach, exact: true }).click(); await expect(page.locator('main [role="alert"]')).toHaveText(m.bookingAuth.refused);
    expect(await snapshot(f.slotId)).toEqual(before);
    const correct = await sessionCookiesWithId(account.email, account.password, baseURL!); await seedAppSession(correct.sessionId!, account.id); await page.context().addCookies(correct.cookies);
    await page.goto(bridge); await page.getByRole("button", { name: m.bookingAuth.attach, exact: true }).click(); await expect(page).toHaveURL(saved.url);
    await expect(page.getByTestId("reference")).toHaveText(saved.reference!); await expect(page.getByTestId("cutoff")).toHaveText(saved.cutoff!);
    expect(await snapshot(f.slotId)).toEqual({ ...before, client_account_id: account.id });
  });
}

test("Stage 4B original guest submission retries exactly after account attachment and a lost response", async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const c = await createTestAccount("client"), f = await fixture(), m = en;
  await select(page, "en", f);
  let interrupted = false;
  await page.route("**/*", async (route) => {
    if (!interrupted && route.request().method() === "POST" && route.request().headers()["next-action"]) {
      interrupted = true; await route.fetch(); await route.abort("failed");
    } else await route.continue();
  });
  const t = m.reservation;
  for (const [name, value] of [[t.name, "Synthetic Client"], [t.mobile, c.mobile], [t.email, c.email]]) await page.getByRole("textbox", { name, exact: false }).fill(value);
  for (const name of [t.policyTick, t.consentTick]) { const box = page.getByRole("checkbox", { name, exact: true }); await box.focus(); await box.press("Space"); }
  await page.getByRole("button", { name: t.submit, exact: true }).click();
  await expect(page.locator('main [role="alert"]')).toHaveText(m.validation.booking.retryable);
  await page.unroute("**/*");
  const before = await snapshot(f.slotId), other = await page.context().newPage();
  try {
    await other.goto(`/en/reserve/summary/${before.id}`);
    await other.getByRole("button", { name: m.bookingAuth.options, exact: true }).click(); await expect(other).toHaveURL(/\/reserve\/continue\//);
    const bridge = other.url(), login = await sessionCookiesWithId(c.email, c.password, baseURL!);
    await seedAppSession(login.sessionId!, c.id); await page.context().addCookies(login.cookies);
    await other.goto(bridge); await other.getByRole("button", { name: m.bookingAuth.attach, exact: true }).click(); await expect(other).toHaveURL(/\/reserve\/summary\//);
    await page.getByRole("button", { name: t.submit, exact: true }).click(); await expect(page).toHaveURL(/\/reserve\/summary\//);
    await expect(page.getByTestId("reference")).toHaveText(before.reference);
    expect(await snapshot(f.slotId)).toEqual({ ...before, client_account_id: c.id });
  } finally { await other.close(); }
});
