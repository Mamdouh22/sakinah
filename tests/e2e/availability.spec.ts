import AxeBuilder from "@axe-core/playwright";
import { test, type Page } from "@playwright/test";
import { connectTestDatabase } from "../../src/lib/db/test-target";
import { cairoWallClockToUtc, cairoDay, dayNoon, formatDate } from "../../src/lib/time";
import { authEnvIsComplete, authSkipReason, clearSignInLimits, createTestAccount, loadTestEnv, seedAppSession, type TestAccount } from "./support/accounts";
import { freshPro, seedClosureOn, seedSlotsOn, seedProtectedReservationOn } from "./support/fresh-pro";
import { sessionCookiesWithId, type BrowserCookie } from "./support/session";
import { LANGS, SLOW, expect, signInViaScreen } from "./support/sign-in-ui";
import { VIEWPORTS, hasHorizontalOverflow } from "./helpers";

/**
 * Slice 004, Stage 2 (US1), Chromium only: a professional adds, deletes, blocks and unblocks a slot on /pro/hours without
 * a page reload (SC-001), on the full week grid (1280) and on the phone's one-day list with its bottom sheet (360); and the
 * page passes axe, has no sideways scroll, correct lang/dir, labelled fields and 44px targets at 360, 768 and 1280 in
 * Arabic and English (G50). Signs in as one professional only, so it is not a multi-role spec. Needs a complete .env.local
 * and migrations 0008 and 0009 applied to that project (skips with a message when .env.local is incomplete).
 */
test.skip(!authEnvIsComplete(), authSkipReason());
test.describe.configure({ timeout: 180_000 });

const BASE = process.env.SAKINAH_TEST_DISCOVERY_RUN === "1" ? "http://localhost:3005" : "http://localhost:3000";
const DIRECTION = { ar: "rtl", en: "ltr" } as const;

let pro: TestAccount;
let cookies: BrowserCookie[];

/** The Cairo calendar day today, and the Sunday that starts the week after this one. */
function nextWeekDay(offset: number): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - d.getUTCDay() + 7 + offset);
  return d.toISOString().slice(0, 10);
}

test.beforeAll(async () => {
  pro = await createTestAccount("professional", { fullName: "Mona Ali" });
  let login = await sessionCookiesWithId(pro.email, pro.password, BASE).catch(() => null);
  for (let attempt = 1; !login && attempt < 4; attempt++) {
    await new Promise((done) => setTimeout(done, 2000 * attempt));
    login = await sessionCookiesWithId(pro.email, pro.password, BASE).catch(() => null);
  }
  if (!login?.sessionId) throw new Error("The test session has no session id.");
  await seedAppSession(login.sessionId, pro.id);
  cookies = login.cookies;

  // Slots in states the screen never writes itself (held, confirmed) and two it does, on the Sunday after this week, for the audits.
  loadTestEnv();
  const sql = await connectTestDatabase(process.env);
  try {
    const day = cairoDay(`${nextWeekDay(0)}T12:00:00Z`);
    const rows: [number, number, number, string][] = [[9, 0, 60, "open"], [11, 0, 30, "blocked"], [13, 0, 60, "held"], [15, 0, 90, "confirmed"]];
    for (const [h, m, d, state] of rows) {
      await sql`insert into availability_slots (professional_id, starts_at, duration_minutes, state) values (${pro.id}, ${cairoWallClockToUtc(day, h, m).toISOString()}, ${d}, ${state}::slot_state)`;
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
});

async function open(page: Page, prefix: string, wide: boolean) {
  await page.goto(`${prefix}/pro/hours`);
  // Until the page script is attached nothing pressed would work: the wide layout shows its panel only once hydrated.
  if (wide) await expect(page.locator('form[data-ready="true"]')).toBeVisible(SLOW);
  else await page.waitForLoadState("networkidle");
}

async function nextWeek(page: Page, label: string, headKey: string, wide: boolean) {
  await page.getByRole("button", { name: label, exact: true }).click();
  await expect(wide ? page.locator(`[data-day-head="${headKey}"]`) : page.locator(`[data-day="${headKey}"]`)).toBeVisible(SLOW);
}

/** A flag on window: it survives only while the page is not reloaded. */
const mark = (page: Page) => page.evaluate(() => ((window as unknown as { __noReload: number }).__noReload = 1));
const unloaded = (page: Page) => page.evaluate(() => (window as unknown as { __noReload?: number }).__noReload === 1);

for (const lang of LANGS) {
  const m = lang.m;
  const dayOffset = lang.code === "ar" ? 0 : 1; // each test of the file uses its own day, so parallel tests never overlap

  test(`1280: add from the grid, block, unblock and delete without a reload (${lang.code})`, async ({ browser }) => {
    const target = nextWeekDay(dayOffset + 1);
    const context = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 900 } });
    try {
      await context.addCookies(cookies);
      const page = await context.newPage();
      await open(page, lang.prefix, true);
      await nextWeek(page, m.ui.nextWeek, target, true);
      await mark(page);

      // Add: press an empty row on the grid; the form is filled with that day and time.
      await page.locator(`[data-cell="${target}T10:00"]`).click();
      await expect(page.getByLabel(m.availability.field_start)).toHaveValue("10:00");
      await page.getByRole("button", { name: m.availability.add_slot_submit }).click();
      const slot = page.locator(`[data-day-col="${target}"] [data-slot-id]`);
      await expect(slot).toHaveCount(1, SLOW);
      await expect(slot).toHaveAttribute("data-state", "open");
      await expect(page.getByTestId("notice")).toContainText(m.availability.done_added);

      // Block, then unblock.
      await slot.click();
      await expect(page.getByTestId("slot-detail")).toBeVisible();
      await page.getByRole("button", { name: m.availability.block_action }).click();
      await expect(slot).toHaveAttribute("data-state", "blocked", SLOW);
      await slot.click();
      await page.getByRole("button", { name: m.availability.unblock_action }).click();
      await expect(slot).toHaveAttribute("data-state", "open", SLOW);

      // Delete.
      await slot.click();
      await page.getByRole("button", { name: m.availability.delete_action }).click();
      await expect(slot).toHaveCount(0, SLOW);
      await expect(page.getByTestId("notice")).toContainText(m.availability.done_deleted);
      expect(await unloaded(page), "the page was reloaded").toBe(true);
    } finally {
      await context.close();
    }
  });

  test(`360: add through the sheet, block, unblock and delete from the one-day list (${lang.code})`, async ({ browser }) => {
    const target = nextWeekDay(dayOffset + 3);
    const context = await browser.newContext({ baseURL: BASE, viewport: { width: 360, height: 800 } });
    try {
      await context.addCookies(cookies);
      const page = await context.newPage();
      await open(page, lang.prefix, false);
      await nextWeek(page, m.ui.nextWeek, target, false);
      await mark(page);
      await page.locator(`[data-day="${target}"]`).click();

      const addButton = page.getByRole("button", { name: m.availability.add_slot_heading, exact: true });
      const sheet = page.getByRole("dialog");
      // The first press can land before the page script is attached: press again until the sheet opens.
      await expect(async () => {
        if (!(await sheet.isVisible())) await addButton.click({ timeout: 2000 });
        await expect(sheet).toBeVisible({ timeout: 2000 });
      }).toPass({ timeout: 30_000 });
      await sheet.getByLabel(m.availability.field_start).fill("10:00");
      await sheet.getByRole("button", { name: m.availability.add_slot_submit }).click();

      const row = page.locator('[data-testid="day-agenda"] li [data-slot-id]');
      await expect(row).toHaveCount(1, SLOW);
      await expect(row).toHaveAttribute("data-state", "open");
      await expect(sheet).toBeHidden();
      await expect(page.getByTestId("notice")).toContainText(m.availability.done_added);

      await row.click();
      await sheet.getByRole("button", { name: m.availability.block_action }).click();
      await expect(row).toHaveAttribute("data-state", "blocked", SLOW);
      await row.click();
      await sheet.getByRole("button", { name: m.availability.unblock_action }).click();
      await expect(row).toHaveAttribute("data-state", "open", SLOW);
      await row.click();
      await sheet.getByRole("button", { name: m.availability.delete_action }).click();
      await expect(row).toHaveCount(0, SLOW);
      expect(await unloaded(page), "the page was reloaded").toBe(true);
    } finally {
      await context.close();
    }
  });

  test(`a refusal is shown in words, with a link when a day off caused it (${lang.code})`, async ({ browser }) => {
    const context = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 900 } });
    try {
      await context.addCookies(cookies);
      const page = await context.newPage();
      await open(page, lang.prefix, true);
      const friday = nextWeekDay(5); // the default weekly day off is Friday and Saturday
      await nextWeek(page, m.ui.nextWeek, friday, true);
      await page.locator(`[data-cell="${friday}T10:00"]`).click();
      await page.getByRole("button", { name: m.availability.add_slot_submit }).click();
      const refusal = page.locator('[data-refusal="slot.closedDay"]');
      await expect(refusal).toBeVisible(SLOW);
      await expect(refusal.getByRole("link", { name: m.availability.open_closures_link })).toHaveAttribute("href", new RegExp("/pro/hours/closures$"));
      // The Sunday slot seeded for the audits runs 09:00 to 10:00; a 60-minute time from 08:30 overlaps it and the database refuses it.
      await page.locator(`[data-cell="${nextWeekDay(0)}T08:30"]`).click();
      await page.getByRole("button", { name: m.availability.add_slot_submit }).click();
      await expect(page.locator('[data-refusal="slot.overlap"]')).toBeVisible(SLOW);
    } finally {
      await context.close();
    }
  });

  for (const vp of VIEWPORTS) {
    test(`${vp.name} ${lang.code}: layout, language, labels, targets and axe on /pro/hours`, async ({ browser }) => {
      const context = await browser.newContext({ baseURL: BASE, viewport: { width: vp.width, height: vp.height } });
      try {
        await context.addCookies(cookies);
        const page = await context.newPage();
        const wide = vp.width >= 768;
        await open(page, lang.prefix, wide);
        await nextWeek(page, m.ui.nextWeek, nextWeekDay(0), wide);
        await expect(page.locator("[data-slot-id]:visible").first()).toBeVisible(SLOW);
        const findings = [...(await audit(page, lang.code, "week"))];

        // Then with the form (side panel) or the sheet open, and with a slot's detail open.
        if (!wide) {
          await page.getByRole("button", { name: m.availability.add_slot_heading, exact: true }).click();
          await expect(page.getByRole("dialog")).toBeVisible();
          findings.push(...(await audit(page, lang.code, "sheet")));
          await page.getByRole("dialog").press("Escape");
        }
        await page.locator('[data-slot-id][data-state="open"]:visible').first().click();
        await expect(page.getByTestId("slot-detail")).toBeVisible();
        findings.push(...(await audit(page, lang.code, "detail")));
        expect(findings).toEqual([]);
      } finally {
        await context.close();
      }
    });
  }
}

/** Findings for the page as it is now: sideways scroll, language and direction, unlabelled fields, small targets, axe. */
async function audit(page: Page, code: "ar" | "en", state: string): Promise<string[]> {
  const out: string[] = [];
  await page.waitForLoadState("networkidle").catch(() => {});
  if (await hasHorizontalOverflow(page)) out.push(`${state}: horizontal scroll`);
  const root = await page.evaluate(() => ({ lang: document.documentElement.lang, dir: document.documentElement.dir }));
  if (root.lang !== code) out.push(`${state}: html lang is "${root.lang}"`);
  if (root.dir !== DIRECTION[code]) out.push(`${state}: html dir is "${root.dir}"`);
  const dom = await page.evaluate(() => {
    const small: string[] = [];
    const unlabelled: string[] = [];
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none";
    };
    const hiddenVisually = (el: Element) => {
      for (let node: Element | null = el; node; node = node.parentElement) {
        const cs = getComputedStyle(node);
        if (cs.position === "absolute" && (parseFloat(cs.width) <= 1 || /rect\(0/.test(cs.clip))) return true;
      }
      return false;
    };
    // The empty grid rows are a pointer shortcut (aria-hidden, out of the tab order); every other control is measured.
    for (const el of document.querySelectorAll<HTMLElement>("button:not([aria-hidden=true]), a[href], input:not([type=hidden]), [role=combobox]")) {
      if (!visible(el) || hiddenVisually(el) || el.getAttribute("data-shell") === "skip") continue; // the skip link is shown only while focused
      const r = el.getBoundingClientRect();
      if (r.width < 43.5 || r.height < 43.5) small.push(`${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 24)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    for (const el of document.querySelectorAll<HTMLInputElement>("input:not([type=hidden])")) {
      if (visible(el) && !(el.labels && el.labels.length) && !el.getAttribute("aria-label") && !el.getAttribute("aria-labelledby")) unlabelled.push(el.type);
    }
    return { small, unlabelled };
  });
  if (dom.small.length) out.push(`${state}: targets under 44px: ${dom.small.join(", ")}`);
  if (dom.unlabelled.length) out.push(`${state}: fields without a label: ${dom.unlabelled.join(", ")}`);
  const axe = await new AxeBuilder({ page }).analyze();
  for (const v of axe.violations.filter((x) => x.impact === "serious" || x.impact === "critical")) out.push(`${state}: axe ${v.impact} ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
  return out;
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Slice 004, Stage 3 (US2): weekly day off and closures on /pro/hours/closures. Every test signs in as its OWN new
 * professional, because the weekly day off belongs to the account and tests run in parallel.
 * ------------------------------------------------------------------------------------------------------------------- */

const freshProHere = () => freshPro(BASE);

/** The label the day list shows for a Cairo day, in the page's language. */
const dayLabel = (dayKey: string, code: "ar" | "en") => formatDate(dayNoon(cairoDay(`${dayKey}T12:00:00Z`)), code);

async function openClosures(page: Page, prefix: string) {
  await page.goto(`${prefix}/pro/hours/closures`);
  // Nothing pressed would work before the page script is attached: the form's flag says it is.
  await expect(page.locator('form[data-ready="true"]')).toBeVisible(SLOW);
  await page.waitForLoadState("networkidle").catch(() => {});
}

/** Picks a day in the add form's list with the mouse. */
async function pickClosureDay(page: Page, dayKey: string, code: "ar" | "en") {
  await page.getByTestId("add-closure-panel").getByRole("combobox").click();
  await page.getByRole("option", { name: dayLabel(dayKey, code), exact: true }).click();
}

for (const lang of LANGS) {
  const m = lang.m;
  const offset = lang.code === "ar" ? 0 : 1; // the two languages never use the same weekday, though each test has its own account anyway

  test(`weekly day off: a day marked off is refused by the add-time form, with a link back to days off (${lang.code})`, async ({ browser }) => {
    const { cookies: own } = await freshProHere();
    const tuesday = nextWeekDay(2);
    const context = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 900 } });
    try {
      await context.addCookies(own);
      const page = await context.newPage();
      await openClosures(page, lang.prefix);
      const toggle = page.locator('[data-weekday="2"]');
      await expect(toggle).toHaveAttribute("aria-pressed", "false");
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-pressed", "true", SLOW);
      await expect(page.getByTestId("notice")).toContainText(m.closures.done_weekly_saved);
      await page.reload();
      await expect(page.locator('[data-weekday="2"]')).toHaveAttribute("aria-pressed", "true"); // it was saved

      await page.goto(`${lang.prefix}/pro/hours`);
      await expect(page.locator('form[data-ready="true"]')).toBeVisible(SLOW);
      await nextWeek(page, m.ui.nextWeek, tuesday, true);
      await page.locator(`[data-cell="${tuesday}T10:00"]`).click();
      await page.getByRole("button", { name: m.availability.add_slot_submit }).click();
      const refusal = page.locator('[data-refusal="slot.closedDay"]');
      await expect(refusal).toBeVisible(SLOW);
      await refusal.getByRole("link", { name: m.availability.open_closures_link }).click();
      await expect(page).toHaveURL(/\/pro\/hours\/closures$/);

      // Turn it off again: the same time can now be added.
      await expect(page.locator('form[data-ready="true"]')).toBeVisible(SLOW);
      await page.locator('[data-weekday="2"]').click();
      await expect(page.locator('[data-weekday="2"]')).toHaveAttribute("aria-pressed", "false", SLOW);
    } finally {
      await context.close();
    }
  });

  test(`weekly day off: refused whole, naming the date, when a booked session is on that weekday (${lang.code})`, async ({ browser }) => {
    const { pro: own, cookies: ownCookies } = await freshProHere();
    const tuesday = nextWeekDay(2 + 7); // two weeks ahead
    const context = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 900 } });
    let protectedReservation: Awaited<ReturnType<typeof seedProtectedReservationOn>> | undefined;
    try {
      protectedReservation = await seedProtectedReservationOn(own.id, tuesday);
      await context.addCookies(ownCookies);
      const page = await context.newPage();
      await openClosures(page, lang.prefix);
      await page.locator('[data-weekday="1"]').click(); // Monday has no booking: a partial apply would save it
      await expect(page.locator('[data-weekday="1"]')).toHaveAttribute("aria-pressed", "true", SLOW);
      await page.locator('[data-weekday="2"]').click();
      const refusal = page.locator('[data-refusal="weekday.bookedSlots"]');
      await expect(refusal).toBeVisible(SLOW);
      await expect(refusal).toContainText(dayLabel(tuesday, lang.code));
      await expect(page.locator('[data-weekday="2"]')).toHaveAttribute("aria-pressed", "false");
      await page.reload();
      await expect(page.locator('[data-weekday="1"]')).toHaveAttribute("aria-pressed", "true"); // Monday, saved by the call before
      await expect(page.locator('[data-weekday="2"]')).toHaveAttribute("aria-pressed", "false"); // Tuesday: nothing was saved
      expect(await protectedReservation.read()).toEqual(protectedReservation.before);
    } finally {
      try { await protectedReservation?.cleanup(); } finally { await context.close(); }
    }
  });

  test(`closure: open times in a whole-day closure disappear from the week view and come back when it is removed (${lang.code})`, async ({ browser }) => {
    const { pro: own, cookies: ownCookies } = await freshProHere();
    const target = nextWeekDay(1 + offset + 7);
    await seedSlotsOn(own.id, target, [[9, 0, 60, "open"], [11, 0, 60, "open"], [13, 0, 60, "blocked"]]);
    const context = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 900 } });
    try {
      await context.addCookies(ownCookies);
      const page = await context.newPage();
      const openCount = () => page.locator(`[data-day-col="${target}"] [data-state="open"]`);
      const goToTarget = async () => {
        await page.goto(`${lang.prefix}/pro/hours`);
        await expect(page.locator('form[data-ready="true"]')).toBeVisible(SLOW);
        for (let i = 0; i < 2; i++) {
          await page.getByRole("button", { name: m.ui.nextWeek, exact: true }).click();
          await expect(page.locator("[aria-busy=true]")).toHaveCount(0, SLOW);
        }
        await expect(page.locator(`[data-day-head="${target}"]`)).toBeVisible(SLOW);
      };

      await goToTarget();
      await expect(openCount()).toHaveCount(2);

      await page.getByRole("link", { name: m.availability.days_off_button }).click();
      await expect(page.locator('form[data-ready="true"]')).toBeVisible(SLOW);
      await expect(page.getByTestId("closures-empty")).toBeVisible();
      await pickClosureDay(page, target, lang.code);
      await page.getByTestId("add-closure-panel").getByRole("textbox", { name: m.closures.reason_label, exact: true }).fill("Family trip");
      await page.getByRole("button", { name: m.availability.add_closure_button }).click();
      const row = page.locator("[data-closure-id]");
      await expect(row).toHaveCount(1, SLOW);
      await expect(row).toContainText(dayLabel(target, lang.code));
      await expect(row).toContainText("Family trip"); // the owner sees their own reason
      await expect(page.getByTestId("notice")).toContainText(m.closures.done_added);

      await goToTarget();
      await expect(openCount()).toHaveCount(0); // hidden
      await expect(page.locator(`[data-day-col="${target}"] [data-state="blocked"]`)).toHaveCount(1); // a blocked time is not hidden

      await page.goto(`${lang.prefix}/pro/hours/closures`);
      await expect(page.locator('form[data-ready="true"]')).toBeVisible(SLOW);
      await page.locator("[data-closure-id]").getByRole("button").click();
      await expect(page.getByTestId("closures-empty")).toBeVisible(SLOW);
      await expect(page.getByTestId("notice")).toContainText(m.closures.done_removed);

      await goToTarget();
      await expect(openCount()).toHaveCount(2); // back, unchanged
    } finally {
      await context.close();
    }
  });

  test(`closure: refused over a booked session, with the count and a link to the bookings; a range that misses it is accepted (${lang.code})`, async ({ browser }) => {
    const { pro: own, cookies: ownCookies } = await freshProHere();
    const target = nextWeekDay(3 + offset);
    const context = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 900 } });
    let protectedReservation: Awaited<ReturnType<typeof seedProtectedReservationOn>> | undefined;
    try {
      protectedReservation = await seedProtectedReservationOn(own.id, target, true);
      await context.addCookies(ownCookies);
      const page = await context.newPage();
      await openClosures(page, lang.prefix);
      const submit = page.getByRole("button", { name: m.availability.add_closure_button });

      await pickClosureDay(page, target, lang.code);
      await submit.click();
      const refusal = page.locator('[data-refusal="closure.bookedSlots"]');
      await expect(refusal).toBeVisible(SLOW);
      await expect(refusal).toContainText(/1|واحدة/);
      await expect(refusal.getByRole("link", { name: m.closures.open_bookings_link })).toHaveAttribute("href", new RegExp("/pro/bookings$"));
      await expect(page.getByTestId("closures-empty")).toBeVisible(); // nothing was written

      // Part of the day that overlaps the booking: refused too. Part of the day that does not: accepted.
      await page.getByRole("radio", { name: m.closures.type_part_day_tab }).click();
      await page.getByTestId("add-closure-panel").getByRole("textbox", { name: m.closures.field_from, exact: true }).fill("09:30");
      await page.getByTestId("add-closure-panel").getByRole("textbox", { name: m.closures.field_to, exact: true }).fill("10:30");
      await submit.click();
      await expect(page.locator('[data-refusal="closure.bookedSlots"]')).toBeVisible(SLOW);
      await page.getByTestId("add-closure-panel").getByRole("textbox", { name: m.closures.field_from, exact: true }).fill("11:00");
      await page.getByTestId("add-closure-panel").getByRole("textbox", { name: m.closures.field_to, exact: true }).fill("12:00");
      await submit.click();
      await expect(page.locator("[data-closure-id]")).toHaveCount(1, SLOW);
      await expect(page.locator('[data-refusal]')).toHaveCount(0);

      // A range that ends before it starts is refused in words (closure.range).
      await page.getByTestId("add-closure-panel").getByRole("textbox", { name: m.closures.field_from, exact: true }).fill("15:00");
      await page.getByTestId("add-closure-panel").getByRole("textbox", { name: m.closures.field_to, exact: true }).fill("14:00");
      await submit.click();
      await expect(page.locator('[data-refusal="closure.range"]')).toBeVisible(SLOW);
      expect(await protectedReservation.read()).toEqual(protectedReservation.before);
    } finally {
      try { await protectedReservation?.cleanup(); } finally { await context.close(); }
    }
  });

  for (const vp of VIEWPORTS) {
    test(`${vp.name} ${lang.code}: layout, language, labels, targets and axe on /pro/hours/closures`, async ({ browser }) => {
      const { pro: own, cookies: ownCookies } = await freshProHere();
      const tuesday = nextWeekDay(2);
      await seedSlotsOn(own.id, tuesday, [[10, 0, 60, "held"]]);
      await seedClosureOn(own.id, nextWeekDay(3), { reason: "Family trip" });
      await seedClosureOn(own.id, nextWeekDay(4), { fromHour: 13, toHour: 15 });
      const context = await browser.newContext({ baseURL: BASE, viewport: { width: vp.width, height: vp.height } });
      try {
        await context.addCookies(ownCookies);
        const page = await context.newPage();
        await openClosures(page, lang.prefix);
        await expect(page.locator("[data-closure-id]")).toHaveCount(2, SLOW);
        const findings = [...(await audit(page, lang.code, "closures"))];

        // The part-day form with its day list open.
        await page.getByRole("radio", { name: m.closures.type_part_day_tab }).click();
        await page.getByTestId("add-closure-panel").getByRole("combobox").click();
        await expect(page.getByRole("listbox")).toBeVisible();
        findings.push(...(await audit(page, lang.code, "part-day form, list open")));
        await page.keyboard.press("Escape");

        // A refusal on screen: a weekly day off over a booked session.
        await page.locator('[data-weekday="2"]').click();
        await expect(page.locator('[data-refusal="weekday.bookedSlots"]')).toBeVisible(SLOW);
        findings.push(...(await audit(page, lang.code, "weekly refusal")));
        expect(findings).toEqual([]);
      } finally {
        await context.close();
      }
    });
  }
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Slice 004, Stage 6: the calendar heat month (FR-018) behind "View in calendar", and who may reach the screens (FR-015).
 * ------------------------------------------------------------------------------------------------------------------- */

const heatCell = (page: Page, key: string) => page.locator(`[data-heat-day="${key}"]`);
const focusedHeatDay = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.heatDay ?? "");

/** Opens the calendar and pages to the month that draws `dayKey` (the first month shown is the one of the week on screen). */
async function openCalendarAt(page: Page, dayKey: string, m: (typeof LANGS)[number]["m"]) {
  await page.getByTestId("calendar-toggle").click();
  await expect(page.getByTestId("mini-calendar")).toBeVisible(SLOW);
  await expect(page.locator("[data-heat-day]").first()).toBeVisible(SLOW); // the first month is drawn before deciding whether to page on
  await expect(page.getByTestId("mini-calendar")).not.toHaveAttribute("aria-busy", "true", SLOW);
  for (let n = 0; n < 3 && (await heatCell(page, dayKey).count()) === 0; n++) {
    await page.getByRole("button", { name: m.availability.calendar_next_month, exact: true }).click();
    await expect(page.getByTestId("mini-calendar")).not.toHaveAttribute("aria-busy", "true", SLOW);
  }
  await expect(heatCell(page, dayKey)).toBeVisible(SLOW);
  await expect(page.getByTestId("mini-calendar")).not.toHaveAttribute("aria-busy", "true", SLOW);
}

for (const lang of LANGS) {
  const m = lang.m;

  test(`calendar heat: tints by count, day-off marks, a name for every day, picking a day opens its week, and it is read again after a change (${lang.code})`, async ({ browser }) => {
    const { pro: own, cookies: ownCookies } = await freshPro(BASE);
    const [mon, tue, wed, thu, fri, sun] = [1, 2, 3, 4, 5, 0].map(nextWeekDay);
    await seedSlotsOn(own.id, mon, [[9, 0, 60, "open"]]); // 1 slot: level 1
    await seedSlotsOn(own.id, tue, [[9, 0, 60, "open"], [10, 0, 60, "open"], [11, 0, 30, "blocked"], [13, 0, 60, "held"], [15, 0, 90, "confirmed"]]); // 4 counted (blocked is not): level 2
    await seedSlotsOn(own.id, wed, [[6, 0, 30, "open"], [7, 0, 30, "open"], [8, 0, 30, "open"], [9, 0, 30, "open"], [10, 0, 30, "open"]]); // 5: level 3
    await seedClosureOn(own.id, thu); // a whole-day block: off
    const context = await browser.newContext({ baseURL: BASE, viewport: { width: 360, height: 800 } });
    try {
      await context.addCookies(ownCookies);
      const page = await context.newPage();
      await open(page, lang.prefix, false);
      await expect(page.getByTestId("mini-calendar")).toHaveCount(0); // closed until asked for
      await openCalendarAt(page, wed, m);

      for (const [key, level] of [[sun, "0"], [mon, "1"], [tue, "2"], [wed, "3"], [thu, "off"], [fri, "off"]] as const) {
        await expect(heatCell(page, key), `${key} should be level ${level}`).toHaveAttribute("data-level", level);
      }
      // Every day says its date and what it holds; colour and hatching are never the only signal.
      const label = (key: string) => dayLabel(key, lang.code);
      if (lang.code === "en") {
        await expect(heatCell(page, tue)).toHaveAttribute("aria-label", `${label(tue)}: 4 appointments`);
        await expect(heatCell(page, mon)).toHaveAttribute("aria-label", `${label(mon)}: 1 appointment`);
        await expect(heatCell(page, sun)).toHaveAttribute("aria-label", `${label(sun)}: no appointments`);
        await expect(heatCell(page, thu)).toHaveAttribute("aria-label", `${label(thu)}: day off`);
      } else {
        await expect(heatCell(page, thu)).toHaveAttribute("aria-label", `${label(thu)}: يوم إجازة`);
        await expect(heatCell(page, sun)).toHaveAttribute("aria-label", `${label(sun)}: لا توجد مواعيد`);
      }
      expect(await hasHorizontalOverflow(page)).toBe(false);

      // Press a day: the board moves to that day, in its week, and the day is marked in both.
      await heatCell(page, wed).click();
      await expect(page.locator(`[data-day="${wed}"]`)).toHaveAttribute("aria-pressed", "true", SLOW);
      await expect(heatCell(page, wed)).toHaveAttribute("aria-pressed", "true");

      // Keyboard: one tab stop; the arrow keys move a day (the arrow towards the next day follows the direction) and a week.
      await heatCell(page, wed).focus();
      await page.keyboard.press(lang.code === "ar" ? "ArrowLeft" : "ArrowRight");
      expect(await focusedHeatDay(page)).toBe(thu);
      await page.keyboard.press("ArrowDown");
      const nextWeekThu = cairoDay(new Date(`${thu}T12:00:00Z`).getTime() + 7 * 86_400_000).key;
      await expect.poll(() => focusedHeatDay(page), SLOW).toBe(nextWeekThu);
      await page.keyboard.press("Enter");
      await expect(page.locator(`[data-day="${nextWeekThu}"]`)).toHaveAttribute("aria-pressed", "true", SLOW);
      await expect(page.locator('[data-heat-day][tabindex="0"]')).toHaveCount(1);

      // Read again after a change: delete the only time on the first day and its tint goes back to none.
      await heatCell(page, mon).click();
      await expect(page.locator(`[data-day="${mon}"]`)).toHaveAttribute("aria-pressed", "true", SLOW);
      await page.locator('[data-testid="day-agenda"] [data-slot-id]').first().click();
      await expect(page.getByTestId("slot-detail")).toBeVisible();
      await page.getByRole("button", { name: m.availability.delete_action, exact: true }).click();
      await expect(page.getByTestId("notice")).toContainText(m.availability.done_deleted, SLOW);
      await expect(heatCell(page, mon)).toHaveAttribute("data-level", "0", SLOW);

      // The toggle closes it again.
      await page.getByTestId("calendar-toggle").click();
      await expect(page.getByTestId("mini-calendar")).toHaveCount(0);
    } finally {
      await context.close();
    }
  });

  for (const vp of VIEWPORTS) {
    test(`${vp.name} ${lang.code}: layout, labels, targets and axe on /pro/hours with the calendar open`, async ({ browser }) => {
      const context = await browser.newContext({ baseURL: BASE, viewport: { width: vp.width, height: vp.height } });
      try {
        await context.addCookies(cookies);
        const page = await context.newPage();
        await open(page, lang.prefix, vp.width >= 768);
        await openCalendarAt(page, cairoDay(new Date()).key, m);
        expect(await audit(page, lang.code, "calendar")).toEqual([]);
      } finally {
        await context.close();
      }
    });
  }

  for (const role of ["applicant", "rejected"] as const) {
    test(`${role}: /pro/hours and /pro/hours/closures lead back to the status page, never to an availability screen (${lang.code})`, async ({ browser }) => {
      await clearSignInLimits();
      const account = await createTestAccount(role, { fullName: "Mona Ali", language: lang.code });
      const context = await browser.newContext({ baseURL: BASE });
      try {
        const page = await context.newPage();
        await signInViaScreen(page, m, lang.prefix, account.email, account.password);
        await expect(page).toHaveURL(new RegExp(`${lang.prefix}/application$`), SLOW);
        for (const path of ["/pro/hours", "/pro/hours/closures"]) {
          await page.goto(`${lang.prefix}${path}`);
          await expect(page).toHaveURL(new RegExp(`${lang.prefix}/application$`), SLOW);
          await expect(page.getByRole("heading", { name: m.availability.page_title })).toHaveCount(0);
          await expect(page.getByTestId("mini-calendar")).toHaveCount(0);
        }
      } finally {
        await context.close();
      }
    });
  }
}
