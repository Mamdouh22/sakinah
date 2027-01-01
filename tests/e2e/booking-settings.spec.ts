import { test, expect, type Browser, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { connectTestDatabase } from "../../src/lib/db/test-target";
import { createTestAccount, seedAppSession, type TestAccount } from "./support/accounts";
import { sessionCookiesWithId, type BrowserCookie } from "./support/session";
import { reservationFixture, reservationAttempt } from "../unit/booking/fixtures";
import type { BookingHarness } from "../unit/booking/harness";
import { cairoDay, cairoWallClockToUtc, shiftDays } from "../../src/lib/time";
import { LOCALES, VIEWPORTS, bookingKeyboardAndDigits, hasHorizontalOverflow } from "./helpers";
import ar from "../../messages/ar.json" with { type: "json" };
import en from "../../messages/en.json" with { type: "json" };

test.describe.configure({ mode: "serial" });
let owner: TestAccount, cookies: BrowserCookie[];
async function database<T>(run: (sql: Awaited<ReturnType<typeof connectTestDatabase>>) => Promise<T>): Promise<T> {
  const sql = await connectTestDatabase(process.env);
  try { return await run(sql); } finally { await sql.end({ timeout: 5 }); }
}
test.beforeAll(async () => {
  owner = await createTestAccount("professional", { fullName: "Settings Owner" });
  await database(async sql => {
    const f = await reservationFixture({ sql } as BookingHarness);
    const applicationId = randomUUID(), decisionId = randomUUID();
    await sql`insert into professional_applications (id,account_id,professional_type,status,current_version,created_at,decided_at,updated_at)
      values (${applicationId},${owner.id},'therapist','approved',1,now(),now(),now())`;
    await sql`insert into application_versions (application_id,version_no,full_name,years_of_experience,specialty_codes,terms_accepted_at,submitted_at)
      values (${applicationId},1,'Settings Owner',5,ARRAY['individual_therapy'],now(),now())`;
    await sql`insert into review_decisions (id,application_id,version_no,decision,identity_check,decided_by,decided_at)
      values (${decisionId},${applicationId},1,'approve',true,${f.reviewerId},now())`;
    await sql`insert into professional_accounts (account_id,approval_decision_id,approved_at) values (${owner.id},${decisionId},now())`;
  });
  const login = await sessionCookiesWithId(owner.email, owner.password, "http://localhost:3005");
  if (!login.sessionId) throw new Error("Missing synthetic Settings session");
  await seedAppSession(login.sessionId, owner.id); cookies = login.cookies;
});
test.beforeEach(async ({ page, baseURL }) => {
  expect(baseURL).toBe("http://localhost:3005"); await page.context().addCookies(cookies);
  await database(async sql => { await sql`update professional_accounts set price_individual_minor=50000,price_couple_minor=90000,
    policy_ar=null,policy_en='Synthetic policy',hold_hours=24,accepts_short_notice=false,instapay_address='original@instapay',vodafone_cash_number=null,
    booking_terms_revision=booking_terms_revision+1,editor_version=editor_version+1 where account_id=${owner.id}`; });
});
const savedAccount = () => database(sql => sql`select * from professional_accounts where account_id=${owner.id}`);
async function save(page: Page, locale: "ar" | "en") {
  const t = locale === "ar" ? ar.settingsEditor : en.settingsEditor;
  await page.getByRole("button", { name: t.save, exact: true }).click();
  await expect(page.getByRole("status")).toHaveText(t.saved);
}
function captureDirectory() {
  const directory = resolve(".test-runs", process.env.SAKINAH_TEST_RUN_ID!, "review");
  mkdirSync(directory, { recursive: true }); return directory;
}

test("Settings Arabic digits save and reload as Western digits", async ({ page }) => {
  const t = ar.settingsEditor;
  await page.goto("/ar/pro/settings");
  for (const [label, digits] of [[t.priceIndividualMinor, "٥٠٠"], [t.priceCoupleMinor, "٩٠٠"], [t.holdHours, "٢٤"]]) {
    const field = page.getByLabel(label, { exact: true });
    await field.fill("");
    await field.pressSequentially(digits);
    await expect(field).toHaveValue(digits);
  }
  await save(page, "ar");
  await page.reload();
  for (const [label, digits] of [[t.priceIndividualMinor, "500"], [t.priceCoupleMinor, "900"], [t.holdHours, "24"]]) {
    await expect(page.getByLabel(label, { exact: true })).toHaveValue(digits);
  }
});

for (const locale of LOCALES) for (const viewport of VIEWPORTS) {
  test(`US2 Settings save/reopen/errors/draft ${locale.code} ${viewport.width}`, async ({ page }) => {
    const t = locale.code === "ar" ? ar.settingsEditor : en.settingsEditor;
    await page.setViewportSize(viewport); await page.goto(`${locale.path}/pro/settings`);
    await expect(page.getByRole("heading", { name: t.heading, exact: true })).toBeVisible();
    await expect(page.getByLabel(t.priceIndividualMinor, { exact: true })).toHaveValue("500");
    await expect(page.getByLabel(t.holdHours, { exact: true })).toHaveValue("24");
    await expect(page.getByRole("checkbox", { name: t.acceptsShortNotice, exact: true })).not.toBeChecked();
    await page.getByLabel(t.priceIndividualMinor, { exact: true }).fill("50");
    await page.getByLabel(t.priceCoupleMinor, { exact: true }).fill("5000");
    await page.getByLabel(t.holdHours, { exact: true }).fill("72");
    await page.getByLabel(t.policyEn, { exact: true }).fill("  Authored policy\nSecond line  ");
    await page.getByLabel(t.instapayAddress, { exact: true }).fill("  name+tag@InstaPay  ");
    await page.getByLabel(t.vodafoneCashNumber, { exact: true }).fill("+20 10 1234-5678");
    await save(page, locale.code); await page.reload();
    await expect(page.getByRole("button", { name: t.save, exact: true })).toBeEnabled();
    await expect(page.getByLabel(t.policyEn, { exact: true })).toHaveValue("  Authored policy\nSecond line  ");
    await expect(page.getByLabel(t.instapayAddress, { exact: true })).toHaveValue("name+tag@InstaPay");
    await expect(page.getByLabel(t.vodafoneCashNumber, { exact: true })).toHaveValue("+201012345678");
    const before = await savedAccount();
    expect(before[0]).toMatchObject({ price_individual_minor: 5000, price_couple_minor: 500000, hold_hours: 72 });
    await page.getByLabel(t.instapayAddress, { exact: true }).fill("pay.example/name@instapay");
    await page.getByLabel(t.priceIndividualMinor, { exact: true }).fill("100");
    await page.getByRole("button", { name: t.save, exact: true }).click();
    await expect(page.getByRole("status")).toHaveText(t.errors.instapayAddress);
    await expect(page.getByRole("status")).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: t.save, exact: true })).toBeInViewport({ ratio: 1 });
    expect(await page.getByRole("button", { name: t.save, exact: true }).evaluate(button => {
      const box = button.getBoundingClientRect();
      return [[box.left + 1, box.top + box.height / 2], [box.right - 1, box.top + box.height / 2], [box.left + box.width / 2, box.top + 1], [box.left + box.width / 2, box.bottom - 1], [box.left + box.width / 2, box.top + box.height / 2]]
        .every(([x,y]) => button.contains(document.elementFromPoint(x,y)));
    })).toBe(true);
    await page.screenshot({ path: resolve(captureDirectory(), `settings-error-${locale.code}-${viewport.width}.png`), fullPage: true });
    expect(await savedAccount()).toEqual(before);
    await page.getByRole("link", { name: t.focusError, exact: true }).focus(); await page.keyboard.press("Enter");
    await expect(page.getByLabel(t.instapayAddress, { exact: true })).toBeFocused();
    await expect(page.getByLabel(t.instapayAddress, { exact: true })).toHaveAttribute("aria-invalid", "true");
    expect(await hasHorizontalOverflow(page)).toBe(false);
    await page.getByRole("button", { name: t.reload, exact: true }).click();
    await expect(page.getByLabel(t.priceIndividualMinor, { exact: true })).toHaveValue("50");
    await bookingKeyboardAndDigits(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.screenshot({ path: resolve(captureDirectory(), `settings-${locale.code}-${viewport.width}.png`), fullPage: true });
    await page.getByLabel(t.priceIndividualMinor, { exact: true }).fill("");
    await page.getByLabel(t.policyEn, { exact: true }).fill("");
    await page.getByLabel(t.instapayAddress, { exact: true }).fill("");
    await page.getByLabel(t.vodafoneCashNumber, { exact: true }).fill("");
    await save(page, locale.code);
    await expect(page.getByTestId("settings-readiness")).toHaveText(t.incomplete);
    await page.reload(); await expect(page.getByRole("button", { name: t.save, exact: true })).toBeEnabled();
    await expect(page.getByLabel(t.priceIndividualMinor, { exact: true })).toHaveValue("");
    await page.screenshot({ path: resolve(captureDirectory(), `settings-draft-${locale.code}-${viewport.width}.png`), fullPage: true });
  });
}

async function openGuest(browser: Browser, hourOffset: number, locale: typeof LOCALES[number], viewport: typeof VIEWPORTS[number]) {
  const copy = locale.code === "ar" ? ar : en;
  const context = await browser.newContext({ baseURL: "http://localhost:3005", viewport });
  const secret = randomBytes(32).toString("hex"), slotId = randomUUID();
  const attempt = await database(async sql => {
    const start = new Date(+cairoWallClockToUtc(shiftDays(cairoDay(new Date()), 2), 12, 0) + hourOffset * 3600000);
    await sql`insert into availability_slots (id,professional_id,starts_at,duration_minutes,state) values (${slotId},${owner.id},${start},60,'open')`;
    await sql`insert into weekly_days_off (professional_id,weekdays) values (${owner.id},ARRAY[]::smallint[]) on conflict (professional_id) do update set weekdays=ARRAY[]::smallint[]`;
    const f = await reservationAttempt({ sql } as BookingHarness, owner.id, slotId);
    await sql`update booking_attempts set capability_hash=${createHash("sha256").update(secret).digest("hex")} where id=${f.input.attemptId}`;
    return f.input.attemptId;
  });
  await context.addCookies([{ name: `sk-booking-${attempt}`, value: secret, url: "http://localhost:3005", httpOnly: true, secure: true, sameSite: "Lax" }]);
  const page = await context.newPage(); await page.goto(`${locale.path}/reserve?attempt=${attempt}`);
  await expect(page.getByRole("heading", { name: copy.reservation.title, exact: true })).toBeVisible();
  for (const [label, value] of [[copy.reservation.name, "Synthetic Client"], [copy.reservation.email, "client@example.test"], [copy.reservation.mobile, "01012345678"]]) await page.getByRole("textbox", { name: label, exact: false }).fill(value);
  for (const label of [copy.reservation.policyTick, copy.reservation.consentTick]) { const box = page.getByRole("checkbox", { name: label, exact: true }); await box.focus(); await box.press("Space"); }
  return { context, page, slotId, attempt };
}
test("US2 stale Settings cannot overwrite a newer save", async ({ page, context }) => {
  await page.goto("/en/pro/settings");
  const other = await context.newPage(); await other.goto("/en/pro/settings");
  await page.getByLabel(en.settingsEditor.instapayAddress, { exact: true }).fill("first@instapay"); await save(page, "en");
  await other.getByLabel(en.settingsEditor.instapayAddress, { exact: true }).fill("stale@instapay");
  await other.getByRole("button", { name: en.settingsEditor.save, exact: true }).click();
  await expect(other.getByRole("status")).toHaveText(en.settingsEditor.stale);
  expect((await savedAccount())[0].instapay_address).toBe("first@instapay"); await other.close();
});

test("US2 no-script Settings cannot submit private values into a URL", async ({ browser }) => {
  const context = await browser.newContext({ baseURL: "http://localhost:3005", javaScriptEnabled: false });
  try {
    await context.addCookies(cookies);
    const page = await context.newPage(); await page.goto("/en/pro/settings");
    await expect(page.locator("main form")).toHaveAttribute("method", "post");
    await expect(page.getByRole("button", { name: en.settingsEditor.save, exact: true })).toBeDisabled();
    await expect(page.getByLabel(en.settingsEditor.instapayAddress, { exact: true })).toBeDisabled();
    expect(new URL(page.url()).search).toBe("");
  } finally { await context.close(); }
});

for (const [index, locale] of LOCALES.entries()) for (const [widthIndex, viewport] of VIEWPORTS.entries()) test(`US2 reservation payment-only/changed-terms/incomplete ${locale.code} ${viewport.width}`, async ({ page, browser }) => {
  const copy = locale.code === "ar" ? ar : en, t = copy.settingsEditor, r = copy.reservation;
  await page.setViewportSize(viewport); await page.goto(`${locale.path}/pro/settings`);
  const offset = (index * VIEWPORTS.length + widthIndex) * 4;
  const guest = await openGuest(browser, offset, locale, viewport);
  try {
    expect(await guest.page.locator("main").innerText()).not.toContain("original@instapay");
    await page.getByLabel(t.instapayAddress, { exact: true }).fill("current@instapay"); await save(page, locale.code);
    await guest.page.getByRole("button", { name: r.submit, exact: true }).click(); await expect(guest.page).toHaveURL(/\/reserve\/summary\//, { timeout: 30000 });
    const rows = await database(sql => sql`select payment_instructions_snapshot from bookings where attempt_id=${guest.attempt}`);
    expect(rows[0].payment_instructions_snapshot).toEqual({ schemaVersion: 1, methods: [{ type: "instapay", destination: "current@instapay" }] });
  } finally { await guest.context.close(); }
  // Use distinct times so real slot-overlap protection remains in force.
  const next = await openGuest(browser, offset + 2, locale, viewport);
  try {
    await page.getByLabel(t.priceIndividualMinor, { exact: true }).fill("600");
    await page.getByLabel(t.policyEn, { exact: true }).fill("Changed authored policy"); await save(page, locale.code);
    await next.page.getByRole("button", { name: r.submit, exact: true }).click();
    await expect(next.page.locator("main").getByRole("alert")).toHaveText(copy.validation.booking.termsChanged);
    await expect(next.page.getByText("Changed authored policy", { exact: true })).toBeVisible();
    for (const label of [r.policyTick, r.consentTick]) await expect(next.page.getByRole("checkbox", { name: label, exact: true })).not.toBeChecked();
    await page.getByLabel(t.instapayAddress, { exact: true }).fill(""); await save(page, locale.code);
    for (const label of [r.policyTick, r.consentTick]) { const box = next.page.getByRole("checkbox", { name: label, exact: true }); await box.focus(); await box.press("Space"); }
    await next.page.getByRole("button", { name: r.submit, exact: true }).click();
    await expect(next.page.locator("main").getByRole("alert")).toHaveText(copy.validation.booking.settingsMissing);
    expect(await hasHorizontalOverflow(next.page)).toBe(false);
    await next.page.screenshot({ path: resolve(captureDirectory(), `settings-reservation-${locale.code}-${viewport.width}.png`), fullPage: true });
    expect(await database(sql => sql`select id from bookings where original_slot_id=${next.slotId}`)).toHaveLength(0);
    expect((await database(sql => sql`select state from availability_slots where id=${next.slotId}`))[0].state).toBe("open");
  } finally { await next.context.close(); }
});
