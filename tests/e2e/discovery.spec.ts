import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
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
test.beforeEach(async ({ baseURL }) => { expect(baseURL).toBe("http://localhost:3005"); });
let professionalId: string, slotId: string, startsAt: string, week: number;
const name = "Discovery Alpha";
test.beforeAll(async () => {
  const sql = await connectTestDatabase(process.env);
  try {
    // Reuse the existing complete synthetic booking fixture in the launcher's run schema.
    // No document/storage fixture or provider professional is needed for public discovery.
    bookingDb(sql);
    const f = await reservationFixture({ sql } as BookingHarness, { verified: true });
    const other = await reservationFixture({ sql } as BookingHarness);
    professionalId = f.professionalId;
    slotId = f.slotId;
    const today = cairoDay(new Date()), day = shiftDays(today, 2);
    startsAt = cairoWallClockToUtc(day, 12, 0).toISOString();
    week = Math.floor((Date.parse(`${day.key}T12:00Z`) - Date.parse(`${weekOf(new Date())[0].key}T12:00Z`)) / (7 * 86400000));
    await sql`update availability_slots set starts_at=${startsAt} where id=${slotId}`;
    await sql`insert into weekly_days_off (professional_id, weekdays) values (${professionalId}, ARRAY[]::smallint[])`;
    await sql`update application_versions set full_name=${name}, licence_number='PSY-12345' where application_id=(select application_id from review_decisions where id=(select approval_decision_id from professional_accounts where account_id=${professionalId}))`;
    await sql`insert into professional_handles (canonical_handle,professional_id) values ('discovery-alpha',${professionalId})`;
    await sql`update professional_accounts set gender='female', bio='Authored public biography', handle='discovery-alpha' where account_id=${professionalId}`;
    await sql`update application_versions set full_name='Discovery Beta', specialty_codes=ARRAY['couples_therapy'] where application_id=(select application_id from review_decisions where id=(select approval_decision_id from professional_accounts where account_id=${other.professionalId}))`;
  } finally { await sql.end({ timeout: 5 }); }
});

async function accessible(page: Page) {
  await bookingKeyboardAndDigits(page);
  expect(await hasHorizontalOverflow(page)).toBe(false);
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
  const small = await page.locator('main button:visible, main a:visible, main input:visible').evaluateAll((elements) => elements.filter((element) => {
    const box = element.getBoundingClientRect();
    return box.width < 44 || box.height < 44;
  }).map((element) => element.textContent));
  expect(small).toEqual([]);
}

for (const locale of LOCALES) for (const viewport of VIEWPORTS) {
  test(`guest discovery ${locale.code} ${viewport.name}: directory profile picker and language selection`, async ({ page }) => {
    const t = locale.code === "ar" ? ar.discovery : en.discovery;
    await page.setViewportSize(viewport);
    await page.goto(`${locale.path}/professionals`);
    await expect(page.locator("html")).toHaveAttribute("lang", locale.code);
    await expect(page.locator("html")).toHaveAttribute("dir", locale.dir);
    const search = page.getByRole("searchbox", { name: t.search });
    await search.fill("Discovery Alpha");
    await expect(page.getByRole("heading", { name })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Discovery Beta" })).toHaveCount(0);
    await search.focus();
    await expect(search).toBeFocused();
    expect(await search.evaluate((el) => getComputedStyle(el).borderWidth)).toBe("2px");
    await accessible(page);
    await page.getByRole("link", { name: t.profile, exact: true }).click();
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    await expect(page.getByText(t.noReviews, { exact: true })).toBeVisible();
    await expect(page.getByText("Authored public biography", { exact: true })).toBeVisible();
    await expect(page.getByTestId("verification-badge")).toHaveCount(1);
    await expect(page.getByTestId("verification-badge")).toHaveAttribute("aria-label", locale.code === "ar" ? ar.badge.label : en.badge.label);
    await expect(page.getByTestId("verification-badge")).not.toHaveAttribute("title");
    await expect(page.locator('[role="tooltip"], select, input[type="date"]')).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText(/PSY-12345|Synthetic policy|@example.test|Unverified|Zoom/);
    await accessible(page);
    await page.getByRole("link", { name: t.chooseTime, exact: true }).click();
    if (week) await page.getByRole("button", { name: t.next, exact: true }).click();
    await expect(page.locator('[data-day]')).toHaveCount(7);
    if(viewport.width===360){
      const tiles=await page.locator('[data-day]').evaluateAll(els=>els.map(el=>{const b=el.getBoundingClientRect();return{x:b.x,y:b.y,right:b.right};}));
      expect(Math.max(...tiles.map(t=>t.y))-Math.min(...tiles.map(t=>t.y))).toBeLessThan(2);
      expect(tiles.every(tile=>tile.x>=0&&tile.right<=360)).toBe(true);
      await expect(page.locator('[data-day][data-state="open"] span[aria-hidden="true"]').first()).toBeVisible();
    }
    const time = page.getByRole("group", { name: t.availableTimes }).getByRole("button").first();
    await time.click();
    const selection = page.getByTestId("selection");
    await expect(selection).toHaveAttribute("data-slot-id", slotId);
    await expect(selection).toHaveAttribute("data-starts-at", startsAt);
    await expect(selection).toHaveAttribute("data-price-minor", "50000");
    await page.getByRole("radio", { name: t.couple, exact: true }).click();
    await expect(selection).toHaveAttribute("data-price-minor", "90000");
    await accessible(page);
    await page.getByRole("radio", { name: locale.code === "ar" ? "English" : "العربية", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", locale.code === "ar" ? "en" : "ar");
    await expect(page.getByTestId("selection")).toHaveAttribute("data-slot-id", slotId);
    await expect(page.getByTestId("selection")).toHaveAttribute("data-starts-at", startsAt);
    await expect(page.getByTestId("selection")).toHaveAttribute("data-price-minor", "90000");
    expect(await hasHorizontalOverflow(page)).toBe(false);
    await page.screenshot({ path: test.info().outputPath(`picker-${locale.code}-${viewport.name}.png`), fullPage: true });
  });
}

test("combined filters, empty/reset, private fields and stale selection", async ({ page }) => {
  await page.goto("/en/professionals");
  const t = en.discovery;
  async function choose(label: string, option: string) {
    const control = page.getByRole("combobox", { name: new RegExp(`^${label}`) });
    await control.focus();
    await page.keyboard.press("Enter");
    await page.getByRole("option", { name: option, exact: true }).click();
  }
  await page.getByRole("searchbox").fill("Discovery");
  await choose(t.role, t.therapist);
  await choose(t.specialty, en.specialties.individual_therapy);
  await choose(t.gender, t.female);
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Discovery Beta" })).toHaveCount(0);
  await choose(t.gender, t.male);
  await expect(page.getByText(t.empty)).toBeVisible();
  await page.getByRole("button", { name: t.reset, exact: true }).click();
  await expect(page.getByRole("heading", { name: "Discovery Beta" })).toBeVisible();
  await page.getByRole("heading", { name: "Discovery Beta" }).locator("xpath=ancestor::section").getByRole("link", { name: t.profile, exact: true }).click();
  await expect(page.getByTestId("verification-badge")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: t.bio, exact: true })).toHaveCount(0);
  await page.goto(`/en/professionals/${professionalId}/slots?week=${week}&slot=00000000-0000-4000-8000-000000000001`);
  await expect(page.getByRole("alert")).toHaveText(t.unavailable);
  await expect(page.getByTestId("selection")).toHaveCount(0);
  await page.goto("/en/professionals/not-an-id/slots");
  await expect(page.getByRole("status")).toHaveText(t.unavailable);
});

test("signed-in client reuses directory profile and picker without creating any hold", async ({ page, baseURL }) => {
  const client = await createTestAccount("client");
  const login = await sessionCookiesWithId(client.email, client.password, baseURL!);
  if (!login.sessionId) throw new Error("Missing synthetic client session");
  await seedAppSession(login.sessionId, client.id);
  await page.context().addCookies(login.cookies);
  for (const locale of LOCALES) for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    await page.goto(`${locale.path}/client/new-booking`);
    await expect(page.locator('[data-area="client"]')).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("dir", locale.dir);
    await page.getByRole("searchbox").fill(name);
    await accessible(page);
  }
  await page.getByRole("link", { name: en.discovery.profile, exact: true }).click();
  await page.getByRole("link", { name: en.discovery.chooseTime, exact: true }).click();
  if (week) await page.getByRole("button", { name: en.discovery.next, exact: true }).click();
  await page.getByRole("group", { name: en.discovery.availableTimes }).getByRole("button").first().click();
  await expect(page.getByTestId("selection")).toHaveAttribute("data-slot-id", slotId);
  const sql = await connectTestDatabase(process.env);
  try {
    expect((await sql`select state from availability_slots where id=${slotId}`)[0].state).toBe("open");
    expect((await sql`select count(*)::int as count from bookings where professional_id=${professionalId}`)[0].count).toBe(0);
  } finally { await sql.end({ timeout: 5 }); }
});
