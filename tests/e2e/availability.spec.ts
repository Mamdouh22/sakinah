import AxeBuilder from "@axe-core/playwright";
import { test, type Page } from "@playwright/test";
import postgres from "postgres";
import { cairoWallClockToUtc, cairoDay } from "../../src/lib/time";
import { authEnvIsComplete, authSkipReason, createTestAccount, loadTestEnv, seedAppSession, type TestAccount } from "./support/accounts";
import { sessionCookiesWithId, type BrowserCookie } from "./support/session";
import { LANGS, SLOW, expect } from "./support/sign-in-ui";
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

const BASE = "http://localhost:3000";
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
  const sql = postgres(process.env.DATABASE_DIRECT_URL ?? "", { max: 1, prepare: false, onnotice: () => {} });
  try {
    const day = cairoDay(`${nextWeekDay(0)}T12:00:00Z`);
    const rows: [number, number, number, string][] = [[9, 0, 60, "open"], [11, 0, 30, "blocked"], [13, 0, 60, "held"], [15, 0, 90, "confirmed"]];
    for (const [h, m, d, state] of rows) {
      await sql`insert into public.availability_slots (professional_id, starts_at, duration_minutes, state) values (${pro.id}, ${cairoWallClockToUtc(day, h, m).toISOString()}, ${d}, ${state}::public.slot_state)`;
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
