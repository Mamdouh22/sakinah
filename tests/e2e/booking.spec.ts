import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readdir } from "node:fs/promises";
import { connectTestDatabase } from "../../src/lib/db/test-target";
import { createTestAccount, seedAppSession } from "./support/accounts";
import { sessionCookiesWithId } from "./support/session";
import { reservationFixture, bookingDb } from "../unit/booking/fixtures";
import type { BookingHarness } from "../unit/booking/harness";
import { cairoDay, cairoWallClockToUtc, shiftDays, weekOf } from "../../src/lib/time";
import { LOCALES, VIEWPORTS, hasHorizontalOverflow, bookingKeyboardAndDigits } from "./helpers";
import ar from "../../messages/ar.json" with { type: "json" };
import en from "../../messages/en.json" with { type: "json" };

test.describe.configure({ mode: "serial" });
async function fixture() {
  const sql = await connectTestDatabase(process.env);
  try {
    bookingDb(sql);
    const f = await reservationFixture({ sql } as BookingHarness);
    const day = shiftDays(cairoDay(new Date()), 2), startsAt = cairoWallClockToUtc(day, 12, 0).toISOString();
    const week = Math.floor((Date.parse(`${day.key}T12:00Z`) - Date.parse(`${weekOf(new Date())[0].key}T12:00Z`)) / (7 * 86400000));
    await sql`update availability_slots set starts_at=${startsAt} where id=${f.slotId}`;
    await sql`insert into weekly_days_off (professional_id, weekdays) values (${f.professionalId}, ARRAY[]::smallint[])`;
    await sql`update professional_accounts set policy_ar='سياسة تجريبية', booking_terms_revision=2 where account_id=${f.professionalId}`;
    return { professionalId: f.professionalId, slotId: f.slotId, startsAt, week, day: day.key };
  } finally { await sql.end({ timeout: 5 }); }
}
async function selection(page: Page, locale: "ar" | "en", f: Awaited<ReturnType<typeof fixture>>) {
  const t = locale === "ar" ? ar : en;
  await page.goto(`${locale === "en" ? "/en" : ""}/professionals/${f.professionalId}/slots?week=${f.week}&day=${f.day}&slot=${f.slotId}`);
  await page.getByRole("button", { name: t.reservation.continue, exact: true }).click();
  await expect(page).toHaveURL(/\/reserve\?attempt=/, { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: t.reservation.title, exact: true })).toBeVisible();
}
async function fill(page: Page, locale: "ar" | "en") {
  const t = locale === "ar" ? ar.reservation : en.reservation;
  await page.getByRole("textbox", { name: t.name, exact: false }).fill("Synthetic Client");
  await page.getByRole("textbox", { name: t.mobile, exact: false }).fill("01012345678");
  await page.getByRole("textbox", { name: t.email, exact: false }).fill("guest@example.test");
}
async function ticks(page: Page, locale: "ar" | "en") {
  const t = locale === "ar" ? ar.reservation : en.reservation;
  for (const name of [t.policyTick, t.consentTick]) {
    const box = page.getByRole("checkbox", { name, exact: true });
    if (!await box.isChecked()) { await box.focus(); await box.press("Space"); }
    await expect(box).toBeChecked();
  }
}
async function accessible(page: Page) {
  await bookingKeyboardAndDigits(page);
  expect(await hasHorizontalOverflow(page)).toBe(false);
  await page.locator("main").evaluate(async (element) => {
    await Promise.all(element.getAnimations({ subtree: true }).filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity).map((animation) => animation.finished.catch(() => {})));
  });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.locator('main button:visible, main a:visible, main input:not([type="checkbox"]):visible').evaluateAll((els) => els.filter((el) => {
    const box = el.getBoundingClientRect(); return box.width < 44 || box.height < 44;
  }).map((el) => el.textContent))).toEqual([]);
}
async function saved(page: Page, locale: "ar" | "en", f: Awaited<ReturnType<typeof fixture>>) {
  const t = locale === "ar" ? ar.reservation : en.reservation;
  await page.getByRole("button", { name: t.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/reserve\/summary\/[a-f0-9-]+$/);
  await expect(page.getByTestId("reference")).toHaveText(/^TH-[A-Z2-9]{5}$/);
  await expect(page.getByTestId("cutoff")).not.toBeEmpty();
  await expect(page.getByTestId("reservation-summary")).toHaveAttribute("data-starts-at", new Date(f.startsAt).toISOString());
  await expect(page.locator("main")).not.toContainText(/guest@example.test|Private synthetic|سياسة تجريبية|email|24 hours/i);
  await expect(page.locator('main a[href*="pay"], main a[href*="receipt"]')).toHaveCount(0);
  const reference = await page.getByTestId("reference").textContent(), cutoff = await page.getByTestId("cutoff").textContent();
  await page.reload();
  await expect(page.getByTestId("reference")).toHaveText(reference!); await expect(page.getByTestId("cutoff")).toHaveText(cutoff!);
  const sql = await connectTestDatabase(process.env);
  try {
    expect(await sql`select id from bookings where original_slot_id=${f.slotId}`).toHaveLength(1);
    expect((await sql`select state from availability_slots where id=${f.slotId}`)[0].state).toBe("held");
  } finally { await sql.end({ timeout: 5 }); }
}

for (const locale of LOCALES) for (const viewport of VIEWPORTS) {
  test(`Stage 4A guest reservation ${locale.code} ${viewport.name}: independent ticks and summary`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const f = await fixture(), t = locale.code === "ar" ? ar.reservation : en.reservation;
    await selection(page, locale.code, f);
    const cookie = (await page.context().cookies()).find((c) => c.name.startsWith("sk-booking-"));
    expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax" });
    const summary = await page.getByTestId("reservation-summary").boundingBox(), form = await page.locator("form").boundingBox();
    expect(summary!.y + summary!.height).toBeLessThan(form!.y);
    await fill(page, locale.code);
    for (const box of await page.getByRole("checkbox").all()) await expect(box).not.toBeChecked();
    await page.getByRole("button", { name: t.submit, exact: true }).click();
    await expect(page.getByRole("checkbox", { name: t.policyTick })).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByRole("checkbox", { name: t.consentTick })).toHaveAttribute("aria-invalid", "true");
    await page.getByText(t.policyTick, { exact: true }).click();
    await page.getByRole("button", { name: t.submit, exact: true }).click();
    await expect(page.getByRole("checkbox", { name: t.consentTick })).toHaveAttribute("aria-invalid", "true");
    await accessible(page);
    await ticks(page, locale.code);
    await page.screenshot({ path: test.info().outputPath(`reservation-${locale.code}-${viewport.name}.png`), fullPage: true });
    await saved(page, locale.code, f); await accessible(page);
  });
}

test("Stage 4A verified client: own prefill and reservation in all six locale/width cells", async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  const account = await createTestAccount("client", { fullName: "Verified Client" });
  const login = await sessionCookiesWithId(account.email, account.password, baseURL!);
  if (!login.sessionId) throw new Error("Missing test session");
  await seedAppSession(login.sessionId, account.id); await page.context().addCookies(login.cookies);
  for (const locale of LOCALES) for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport); const f = await fixture(), t = locale.code === "ar" ? ar.reservation : en.reservation;
    await selection(page, locale.code, f);
    await expect(page.getByRole("textbox", { name: t.name, exact: false })).toHaveValue("Verified Client");
    await expect(page.getByRole("textbox", { name: t.email, exact: false })).toHaveValue(account.email);
    await ticks(page, locale.code); await accessible(page); await saved(page, locale.code, f);
    const sql = await connectTestDatabase(process.env);
    try { expect((await sql`select client_account_id from bookings where original_slot_id=${f.slotId}`)[0].client_account_id).toBe(account.id); }
    finally { await sql.end({ timeout: 5 }); }
    const other = await page.context().browser()!.newContext();
    try { const denied = await other.newPage(); await denied.goto(page.url()); await expect(denied.getByTestId("reference")).toHaveCount(0); }
    finally { await other.close(); }
  }
});

test("Stage 4A invalid contact, 500/501 notes, repeated changed terms and lost response exact retry", async ({ page }) => {
  const f = await fixture(), t = en.reservation;
  await selection(page, "en", f); await ticks(page, "en");
  await page.getByRole("button", { name: t.submit }).click();
  for (const name of [t.name, t.mobile, t.email]) await expect(page.getByRole("textbox", { name, exact: false })).toHaveAttribute("aria-invalid", "true");
  await fill(page, "en");
  for (const [name, value] of [[t.name, "1"], [t.mobile, "123"], [t.email, "bad"]]) {
    await page.getByRole("textbox", { name, exact: false }).fill(value);
    await page.getByRole("button", { name: t.submit }).click();
    await expect(page.getByRole("textbox", { name, exact: false })).toHaveAttribute("aria-invalid", "true");
    await fill(page, "en");
  }
  const notes = page.getByRole("textbox", { name: t.notes });
  await notes.evaluate((el) => el.removeAttribute("maxlength")); await notes.fill("x".repeat(501));
  await page.getByRole("button", { name: t.submit }).click(); await expect(notes).toHaveAttribute("aria-invalid", "true");
  await notes.fill("x".repeat(500));
  for (const revision of [3, 4]) {
    const sql = await connectTestDatabase(process.env);
    try { await sql`update professional_accounts set price_individual_minor=${50000 + revision * 1000}, policy_en=${`Policy ${revision}`}, booking_terms_revision=${revision} where account_id=${f.professionalId}`; }
    finally { await sql.end({ timeout: 5 }); }
    await page.getByRole("button", { name: t.submit }).click();
    await expect(page.locator("main").getByRole("alert")).toHaveText(en.validation.booking.termsChanged);
    for (const box of await page.getByRole("checkbox").all()) await expect(box).not.toBeChecked();
    await expect(page.getByText(`Policy ${revision}`, { exact: true })).toBeVisible();
    await ticks(page, "en");
  }
  let interrupted = false;
  await page.route("**/*", async (route) => {
    if (!interrupted && route.request().method() === "POST" && route.request().headers()["next-action"]) {
      interrupted = true; await route.fetch(); await route.abort("failed");
    } else await route.continue();
  });
  await page.getByRole("button", { name: t.submit }).click();
  await expect(page.locator("main").getByRole("alert")).toHaveText(en.validation.booking.retryable);
  await page.unroute("**/*");
  await saved(page, "en", f);
  const sql = await connectTestDatabase(process.env);
  try { const [row] = await sql`select notes, price_minor, policy_snapshot from bookings where original_slot_id=${f.slotId}`;
    expect(row).toEqual({ notes: "x".repeat(500), price_minor: 54000, policy_snapshot: "Policy 4" }); }
  finally { await sql.end({ timeout: 5 }); }
});

test("Stage 4A locale/type refresh preserves attempt and UTC meaning; stale selection refuses", async ({ page }) => {
  const f = await fixture(); await selection(page, "ar", f); await fill(page, "ar"); await ticks(page, "ar");
  const attempt = new URL(page.url()).searchParams.get("attempt");
  await page.getByRole("radio", { name: "English", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  expect(new URL(page.url()).searchParams.get("attempt")).toBe(attempt);
  await expect(page.getByTestId("reservation-summary")).toHaveAttribute("data-price-minor", "50000");
  await expect(page.getByTestId("reservation-summary")).toHaveAttribute("data-starts-at", new Date(f.startsAt).toISOString());
  for (const box of await page.getByRole("checkbox").all()) await expect(box).not.toBeChecked();
  await ticks(page, "en");
  await page.getByRole("radio", { name: en.discovery.couple, exact: true }).click();
  await expect(page.getByTestId("reservation-summary")).toHaveAttribute("data-price-minor", "90000");
  for (const box of await page.getByRole("checkbox").all()) await expect(box).not.toBeChecked();
  await page.getByRole("radio", { name: "العربية", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  expect(new URL(page.url()).searchParams.get("attempt")).toBe(attempt);
  await expect(page.getByTestId("reservation-summary")).toHaveAttribute("data-price-minor", "90000");
  await fill(page, "ar"); await ticks(page, "ar");
  const sql = await connectTestDatabase(process.env);
  try { await sql`update availability_slots set state='blocked' where id=${f.slotId}`; } finally { await sql.end({ timeout: 5 }); }
  await page.getByRole("button", { name: ar.reservation.submit }).click();
  await expect(page.locator("main").getByRole("alert")).toHaveText(ar.validation.booking.unavailable);
  await page.reload(); await expect(page.locator("main").getByRole("alert")).toHaveText(ar.validation.booking.unavailable);
});

test.afterAll(async () => {
  const mailbox = process.env.SAKINAH_TEST_MAILBOX_DIRECTORY!;
  const files = await readdir(mailbox, { recursive: true }).catch((error: NodeJS.ErrnoException) => { if (error.code === "ENOENT") return []; throw error; });
  expect(files.filter((file) => file.endsWith(".json"))).toEqual([]);
});
