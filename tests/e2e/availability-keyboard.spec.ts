import { test, type Page } from "@playwright/test";
import { authEnvIsComplete, authSkipReason, createTestAccount, seedAppSession, type TestAccount } from "./support/accounts";
import { freshPro, seedSlotsOn } from "./support/fresh-pro";
import { sessionCookiesWithId, type BrowserCookie } from "./support/session";
import { LANGS, SLOW, expect } from "./support/sign-in-ui";

/**
 * Slice 004, Stage 2 (US1), Chromium only: the whole add-time flow on /pro/hours with the keyboard alone (Tab, Shift+Tab,
 * Enter, Space and the arrow keys; no pointer), at 768 and 1280 (side panel) and 360 (bottom sheet), in Arabic and English.
 * It checks the skip link, that the day list opens and picks with the arrow keys, and that focus lands on a real, visible
 * control afterwards (never a hidden grid cell, never the grid itself). One more test checks the day list inside a short,
 * scrolling phone sheet. Each test uses its own week and day so parallel tests never meet. Same set-up as availability.spec.ts.
 */
test.skip(!authEnvIsComplete(), authSkipReason());
test.describe.configure({ timeout: 180_000 });

const BASE = process.env.SAKINAH_TEST_DISCOVERY_RUN === "1" ? "http://localhost:3005" : "http://localhost:3000";

let pro: TestAccount;
let cookies: BrowserCookie[];

/** The Cairo day `offset` days after the Sunday that starts the week after this one. */
function dayAfterNextWeekStart(offset: number): string {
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
});

const focusedMatches = (page: Page, selector: string) => page.evaluate((s) => Boolean(document.activeElement?.matches(s)), selector);

/** Tab (then, if it was passed, Shift+Tab) until the element matching `selector` has focus. Returns how many presses it took. */
async function tabTo(page: Page, selector: string, max = 90): Promise<number> {
  for (const key of ["Tab", "Shift+Tab"]) {
    for (let n = 0; n <= max; n++) {
      if (await focusedMatches(page, selector)) return n;
      await page.keyboard.press(key);
    }
  }
  throw new Error(`Keyboard focus never reached ${selector}`);
}

/** Focus is on a real, visible control: not the page, not the grid region, not anything inside an aria-hidden subtree. */
async function expectSensibleFocus(page: Page, where: string) {
  const info = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return { ok: false, why: "focus is on the page body" };
    if (el.closest("[aria-hidden=true]")) return { ok: false, why: "focus is inside an aria-hidden element" };
    if (el.tagName === "SECTION" || el.tagName === "MAIN") return { ok: false, why: `focus fell back to the ${el.tagName.toLowerCase()} container` };
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    if (r.width === 0 || r.height === 0 || cs.visibility === "hidden") return { ok: false, why: "the focused element is not visible" };
    return { ok: true, why: "" };
  });
  expect(info.ok, `${where}: ${info.why}`).toBe(true);
}

/** Opens the page and waits until the script is attached (the wide layout shows its panel only then). */
async function open(page: Page, prefix: string, wide: boolean) {
  await page.goto(`${prefix}/pro/hours`);
  if (wide) await expect(page.locator('form[data-ready="true"]')).toBeVisible(SLOW);
  else await expect(page.locator("[data-add-time]")).toBeVisible(SLOW);
  await page.waitForLoadState("networkidle").catch(() => {});
}

/** Next week, `times` times, pressing the button with Tab and Enter. */
async function keyboardToWeek(page: Page, nextLabel: string, times: number, lastDay: string, wide: boolean) {
  for (let i = 0; i < times; i++) {
    await tabTo(page, `button[aria-label="${nextLabel}"]`);
    await page.keyboard.press("Enter");
    await expect(page.locator("[aria-busy=true]")).toHaveCount(0, SLOW);
  }
  await expect(wide ? page.locator(`[data-day-head="${lastDay}"]`) : page.locator(`[data-day="${lastDay}"]`)).toBeVisible(SLOW);
}

/** Opens the day list with Enter, moves `steps` down with the arrow keys and picks with Enter. Focus stays on the list's button. */
async function pickDay(page: Page, combo: string, steps: number) {
  await page.keyboard.press("Enter");
  await expect(page.locator(`${combo}[aria-expanded="true"]`)).toBeVisible();
  for (let i = 0; i < steps; i++) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.locator(`${combo}[aria-expanded="false"]`)).toBeVisible();
}

/** From the day list: Tab to the start time, Shift+Tab back and forward again, type 10:00, Tab to the length, Tab to the button. */
async function fillFormAndFocusSubmit(page: Page, scope: string, labels: { start: string; submit: string }) {
  const combo = `${scope} [role=combobox]`;
  await page.keyboard.press("Tab");
  expect(await focusedMatches(page, `${scope} input[type=time]`), "Tab from the day list reaches the start time").toBe(true);
  await page.keyboard.press("Shift+Tab");
  expect(await focusedMatches(page, combo), "Shift+Tab goes back to the day list").toBe(true);
  await page.keyboard.press("Tab");
  await page.keyboard.type("1000A"); // hour, minute, AM (a 24-hour keyboard ignores the A)
  await expect(page.getByLabel(labels.start)).toHaveValue("10:00");
  // A time field has one Tab stop per part (hour, minute, AM/PM); a few presses leave it, and the next stop is the length.
  for (let n = 0; n < 3 && !(await focusedMatches(page, `${scope} input[type=number]`)); n++) await page.keyboard.press("Tab");
  expect(await focusedMatches(page, `${scope} input[type=number]`), "Tab from the start time reaches the length").toBe(true);
  await page.keyboard.press("Tab");
  expect(await focusedMatches(page, `${scope} button[type=submit]`), "Tab from the length reaches the submit button").toBe(true);
}

/** Tab until the focused element's text is `text` (a button's label). */
async function tabToText(page: Page, text: string, max = 40) {
  for (let n = 0; n <= max; n++) {
    if ((await page.evaluate(() => document.activeElement?.textContent?.trim() ?? "")) === text) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`Keyboard focus never reached the "${text}" button`);
}

for (const [langIndex, lang] of LANGS.entries()) {
  const m = lang.m;
  const weeksAhead = 2 + langIndex; // week after next (ar) or three weeks on (en): no other spec looks there
  const submitKey = langIndex === 0 ? "Space" : "Enter";

  for (const [viewIndex, vp] of [{ width: 768, height: 1024 }, { width: 1280, height: 900 }].entries()) {
    test(`${vp.width} keyboard only: skip link, add a time, focus returns to the form (${lang.code})`, async ({ browser }) => {
      const target = dayAfterNextWeekStart(7 * (weeksAhead - 1) + viewIndex);
      const context = await browser.newContext({ baseURL: BASE, viewport: vp, locale: "en-US" });
      try {
        await context.addCookies(cookies);
        const page = await context.newPage();
        await open(page, lang.prefix, true);
        await keyboardToWeek(page, m.ui.nextWeek, weeksAhead, target, true);

        // The skip link is reached in a handful of Tab presses and jumps past every time in the week to the form.
        const presses = await tabTo(page, "a[href=\"#add-slot-form\"]");
        expect(await page.evaluate(() => document.activeElement?.textContent), "the skip link text").toBe(m.availability.skip_to_form);
        expect(presses, "Tab presses from the first control to the skip link").toBeLessThan(40);
        await page.keyboard.press("Enter");
        const scope = '[data-testid="side-panel"]';
        expect(await focusedMatches(page, `${scope} [role=combobox]`), "the skip link lands on the form's first field").toBe(true);

        await pickDay(page, `${scope} [role=combobox]`, viewIndex);
        await fillFormAndFocusSubmit(page, scope, { start: m.availability.field_start, submit: m.availability.add_slot_submit });
        await page.keyboard.press(submitKey);

        const slot = page.locator(`[data-day-col="${target}"] [data-slot-id]`);
        await expect(slot).toHaveCount(1, SLOW);
        await expect(slot).toHaveAttribute("data-state", "open");
        await expect(page.getByTestId("notice")).toContainText(m.availability.done_added);

        // Focus: on the form's start time, ready for the next one; not on a hidden grid cell, not on the grid.
        await expect(page.locator(`${scope} input[type=time]`)).toBeFocused();
        await expectSensibleFocus(page, "after adding");
        await page.keyboard.press("Shift+Tab");
        expect(await focusedMatches(page, `${scope} [role=combobox]`), "Shift+Tab from the start time reaches the day list").toBe(true);
      } finally {
        await context.close();
      }
    });
  }

  test(`360 keyboard only: skip link, add a time through the sheet, focus returns to the button (${lang.code})`, async ({ browser }) => {
    const target = dayAfterNextWeekStart(7 * (weeksAhead - 1) + 2);
    const context = await browser.newContext({ baseURL: BASE, viewport: { width: 360, height: 800 }, locale: "en-US" });
    try {
      await context.addCookies(cookies);
      const page = await context.newPage();
      await open(page, lang.prefix, false);
      await keyboardToWeek(page, m.ui.nextWeek, weeksAhead, target, false);

      // The day strip: Tab to the day and press Space.
      await tabTo(page, `[data-day="${target}"]`);
      await page.keyboard.press("Space");
      await expect(page.locator(`[data-day="${target}"]`)).toHaveAttribute("aria-pressed", "true");

      // The skip link jumps to the "Add available time" button; Enter opens the sheet, with focus inside it.
      await tabTo(page, "a[href=\"#add-slot-form\"]");
      await page.keyboard.press("Enter");
      expect(await focusedMatches(page, "[data-add-time]"), "the skip link lands on the add button").toBe(true);
      await page.keyboard.press("Enter");
      const sheet = page.getByRole("dialog");
      await expect(sheet).toBeVisible(SLOW);
      expect(await focusedMatches(page, "dialog [role=combobox]"), "the sheet opens with focus on its first field").toBe(true);

      // Escape closes it and gives focus back to the button; open it again.
      await page.keyboard.press("Escape");
      await expect(sheet).toBeHidden();
      expect(await focusedMatches(page, "[data-add-time]"), "Escape returns focus to the add button").toBe(true);
      await page.keyboard.press("Space");
      await expect(sheet).toBeVisible();

      await pickDay(page, "dialog [role=combobox]", 2);
      await fillFormAndFocusSubmit(page, "dialog", { start: m.availability.field_start, submit: m.availability.add_slot_submit });
      await page.keyboard.press(submitKey);

      const row = page.locator(`[data-testid="day-agenda"] li [data-slot-id]`);
      await expect(row).toHaveCount(1, SLOW);
      await expect(page.locator(`[data-day="${target}"]`)).toHaveAttribute("aria-pressed", "true"); // landed on this test's own day
      await expect(row).toHaveAttribute("data-state", "open");
      await expect(sheet).toBeHidden();
      await expect(page.getByTestId("notice")).toContainText(m.availability.done_added);

      // Focus: back on the add button, so another time can be added at once.
      await expect(page.locator("[data-add-time]")).toBeFocused();
      await expectSensibleFocus(page, "after adding");
    } finally {
      await context.close();
    }
  });

  for (const wide of [true, false]) {
    test(`${wide ? "1280" : "360"} keyboard only: block, unblock and delete leave focus on a real control (${lang.code})`, async ({ browser }) => {
      const dayIndex = 3 + (wide ? 0 : 1); // Sunday = 0. The day list always opens on Sunday, so this is also how many steps down it takes.
      const target = dayAfterNextWeekStart(7 * (weeksAhead - 1) + dayIndex);
      const context = await browser.newContext({ baseURL: BASE, viewport: wide ? { width: 1280, height: 900 } : { width: 360, height: 800 }, locale: "en-US" });
      try {
        await context.addCookies(cookies);
        const page = await context.newPage();
        await open(page, lang.prefix, wide);
        await keyboardToWeek(page, m.ui.nextWeek, weeksAhead, target, wide);
        const scope = wide ? '[data-testid="side-panel"]' : "dialog";
        const slot = wide ? page.locator(`[data-day-col="${target}"] [data-slot-id]`) : page.locator('[data-testid="day-agenda"] li [data-slot-id]');
        const addTarget = wide ? `${scope} input[type=time]` : "[data-add-time]";

        // A time to work on, added with the keyboard.
        if (!wide) {
          await tabTo(page, `[data-day="${target}"]`);
          await page.keyboard.press("Space");
          await tabTo(page, "[data-add-time]");
          await page.keyboard.press("Enter");
          await expect(page.getByRole("dialog")).toBeVisible(SLOW);
        } else {
          await tabTo(page, `${scope} [role=combobox]`);
        }
        await pickDay(page, `${scope} [role=combobox]`, dayIndex);
        await fillFormAndFocusSubmit(page, scope, { start: m.availability.field_start, submit: m.availability.add_slot_submit });
        await page.keyboard.press("Enter");
        await expect(slot).toHaveCount(1, SLOW);
        // The time must land on the day this test owns (B-03: it once landed on Sunday and passed by accident when run alone).
        if (!wide) await expect(page.locator(`[data-day="${target}"]`)).toHaveAttribute("aria-pressed", "true");
        await expect(page.locator(addTarget)).toBeFocused();

        const sensibleSlot = async (state: string, where: string) => {
          await expect(slot).toHaveAttribute("data-state", state, SLOW);
          await expect(slot).toBeFocused(); // its own button, now showing the new state
          await expectSensibleFocus(page, where);
        };
        const focusSlot = () => tabTo(page, wide ? `[data-day-col="${target}"] [data-slot-id]` : '[data-testid="day-agenda"] li [data-slot-id]');

        // Block: focus stays on the time's own button.
        await focusSlot();
        await page.keyboard.press("Enter");
        await expect(page.getByTestId("slot-detail")).toBeVisible();
        await tabToText(page, m.availability.block_action);
        await page.keyboard.press("Enter");
        await sensibleSlot("blocked", "after blocking");

        // Unblock: the same.
        await page.keyboard.press("Space");
        await expect(page.getByTestId("slot-detail")).toBeVisible();
        await tabToText(page, m.availability.unblock_action);
        await page.keyboard.press("Space");
        await sensibleSlot("open", "after unblocking");

        // Delete: the time is gone; focus goes where the next one is added, as after an add.
        await page.keyboard.press("Enter");
        await expect(page.getByTestId("slot-detail")).toBeVisible();
        await tabToText(page, m.availability.delete_action);
        await page.keyboard.press("Enter");
        await expect(slot).toHaveCount(0, SLOW);
        await expect(page.getByTestId("notice")).toContainText(m.availability.done_deleted);
        await expect(page.locator(addTarget)).toBeFocused();
        await expectSensibleFocus(page, "after deleting");
      } finally {
        await context.close();
      }
    });
  }

  test(`360 short screen: the day list opens, scrolls and picks with the keyboard inside the sheet (${lang.code})`, async ({ browser }) => {
    const context = await browser.newContext({ baseURL: BASE, viewport: { width: 360, height: 340 }, locale: "en-US" });
    try {
      await context.addCookies(cookies);
      const page = await context.newPage();
      await open(page, lang.prefix, false);
      await tabTo(page, "[data-add-time]");
      await page.keyboard.press("Enter");
      const sheet = page.getByRole("dialog");
      await expect(sheet).toBeVisible(SLOW);

      // Scroll the sheet to its end by tabbing down to the button, then back up to the day list.
      await tabTo(page, "dialog button[type=submit]");
      await tabTo(page, "dialog [role=combobox]");
      const scrollTop = await page.evaluate(() => document.querySelector("dialog[open] > div")?.scrollTop ?? 0);
      const scrollable = await page.evaluate(() => {
        const box = document.querySelector("dialog[open] > div");
        return box ? box.scrollHeight > box.clientHeight : false;
      });
      expect(scrollable, "the sheet is short enough to scroll at this height").toBe(true);

      await page.keyboard.press("Enter");
      await expect(page.locator('dialog [role=combobox][aria-expanded="true"]')).toBeVisible();
      const options = await page.locator("dialog [role=option]").count();
      expect(options).toBe(7);
      const hidden: string[] = [];
      for (let i = 1; i < options; i++) {
        await page.keyboard.press("ArrowDown");
        // The highlighted option must be inside the screen and inside every box that clips it (the list, the sheet).
        const clipped = await page.evaluate(() => {
          const combo = document.querySelector("dialog [role=combobox]");
          const id = combo?.getAttribute("aria-activedescendant");
          const el = id ? document.getElementById(id) : null;
          if (!el) return "no highlighted option";
          const r = el.getBoundingClientRect();
          const inside = (box: { top: number; bottom: number }) => r.top >= box.top - 1 && r.bottom <= box.bottom + 1;
          if (!inside({ top: 0, bottom: window.innerHeight })) return "outside the screen";
          for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
            const cs = getComputedStyle(node);
            if (cs.overflowY !== "visible" && !inside(node.getBoundingClientRect())) return `clipped by <${node.tagName.toLowerCase()}${node.getAttribute("role") ? ` role=${node.getAttribute("role")}` : ""}>`;
          }
          return "";
        });
        if (clipped) hidden.push(`option ${i + 1}: ${clipped}`);
      }
      expect(hidden, `scrolled by ${scrollTop}px before opening`).toEqual([]);
      await page.keyboard.press("Enter");
      await expect(page.locator('dialog [role=combobox][aria-expanded="false"]')).toBeVisible();
    } finally {
      await context.close();
    }
  });
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Slice 004, Stage 3 (US2): /pro/hours/closures with the keyboard alone. Every test signs in as its OWN new professional,
 * because the weekly day off belongs to the account and tests run in parallel.
 * ------------------------------------------------------------------------------------------------------------------- */

const PANEL = '[data-testid="add-closure-panel"]';

async function openClosures(page: Page, prefix: string) {
  await page.goto(`${prefix}/pro/hours/closures`);
  await expect(page.locator('form[data-ready="true"]')).toBeVisible(SLOW);
  await page.waitForLoadState("networkidle").catch(() => {});
}

/** Tab (or the given key) until the focused field's label starts with `label`. A time field has several Tab stops, so this may take a few presses. */
async function tabToField(page: Page, label: string, key = "Tab") {
  for (let n = 0; n < 12; n++) {
    const text = await page.evaluate(() => (document.activeElement as HTMLInputElement | null)?.labels?.[0]?.textContent ?? "");
    if (text.startsWith(label)) return;
    await page.keyboard.press(key);
  }
  throw new Error(`Keyboard focus never reached the "${label}" field`);
}

/** The form's first control: where focus goes after an add, and where the skip link lands. */
const formStart = `${PANEL} [role=radio][aria-checked=true]`;

for (const [langIndex, lang] of LANGS.entries()) {
  const m = lang.m;
  const submitKey = langIndex === 0 ? "Space" : "Enter";
  const forward = langIndex === 0 ? "ArrowLeft" : "ArrowRight"; // the arrow that moves to the next option in this direction

  for (const vp of [{ width: 1280, height: 900 }, { width: 768, height: 1024 }]) {
    test(`${vp.width} closures, keyboard only: weekly toggles, skip link, add two, remove both, focus always on a real control (${lang.code})`, async ({ browser }) => {
      const { cookies: own } = await freshPro(BASE);
      const context = await browser.newContext({ baseURL: BASE, viewport: vp, locale: "en-US" });
      try {
        await context.addCookies(own);
        const page = await context.newPage();
        await openClosures(page, lang.prefix);

        // Weekly day off: Tab to Monday's toggle, Space presses it, focus stays on it; Space again turns it back.
        await tabTo(page, '[data-weekday="1"]');
        await page.keyboard.press("Space");
        await expect(page.locator('[data-weekday="1"]')).toHaveAttribute("aria-pressed", "true", SLOW);
        await expect(page.getByTestId("notice")).toContainText(m.closures.done_weekly_saved);
        await expect(page.locator('[data-weekday="1"]')).toBeFocused();
        await expectSensibleFocus(page, "after a weekly toggle");
        await page.keyboard.press("Enter");
        await expect(page.locator('[data-weekday="1"]')).toHaveAttribute("aria-pressed", "false", SLOW);
        await expect(page.locator('[data-weekday="1"]')).toBeFocused();

        // The skip link jumps past the weekly toggles and the list to the form's first control.
        const presses = await tabTo(page, 'a[href="#add-closure-form"]');
        expect(await page.evaluate(() => document.activeElement?.textContent), "the skip link text").toBe(m.closures.skip_to_form);
        expect(presses, "Tab presses from the first control to the skip link").toBeLessThan(40);
        await page.keyboard.press("Enter");
        expect(await focusedMatches(page, formStart), "the skip link lands on the form's first control").toBe(true);

        // Add two whole days: the day list with the arrow keys, the reason by typing, the button with Space or Enter.
        for (const steps of [2, 3]) {
          expect(await focusedMatches(page, formStart), "focus is on the form's first control before each add").toBe(true);
          await page.keyboard.press("Tab");
          expect(await focusedMatches(page, `${PANEL} [role=combobox]`), "Tab from the type reaches the day list").toBe(true);
          await pickDay(page, `${PANEL} [role=combobox]`, steps);
          await page.keyboard.press("Tab");
          expect(await focusedMatches(page, `${PANEL} input[type=text]`), "Tab from the day list reaches the reason").toBe(true);
          await page.keyboard.type(`Trip ${steps}`);
          await page.keyboard.press("Tab");
          expect(await focusedMatches(page, `${PANEL} button[type=submit]`), "Tab from the reason reaches the button").toBe(true);
          await page.keyboard.press(submitKey);
          await expect(page.locator("[data-closure-id]")).toHaveCount(steps - 1, SLOW);
          await expect(page.getByTestId("notice")).toContainText(m.closures.done_added);
          // Focus: back on the form's first control, ready for the next one; not on the page, not on a container.
          await expect(page.locator(formStart)).toBeFocused();
          await expectSensibleFocus(page, "after adding a day off");
        }
        await expect(page.locator("[data-closure-id]").first()).toContainText("Trip 2");

        // Remove the first row with the keyboard: focus moves to the next row's Remove button.
        await tabTo(page, "button[data-remove-id]");
        const firstId = await page.evaluate(() => document.activeElement?.getAttribute("data-remove-id"));
        const secondId = await page.locator("[data-closure-id]").nth(1).getAttribute("data-closure-id");
        expect(firstId).not.toBe(secondId);
        await page.keyboard.press("Enter");
        await expect(page.locator("[data-closure-id]")).toHaveCount(1, SLOW);
        await expect(page.getByTestId("notice")).toContainText(m.closures.done_removed);
        await expect(page.locator(`button[data-remove-id="${secondId}"]`)).toBeFocused();
        await expectSensibleFocus(page, "after removing the first row");

        // Remove the last one: nothing left in the list, so focus goes to the form's first control.
        await page.keyboard.press("Space");
        await expect(page.getByTestId("closures-empty")).toBeVisible(SLOW);
        await expect(page.locator(formStart)).toBeFocused();
        await expectSensibleFocus(page, "after removing the last row");
      } finally {
        await context.close();
      }
    });
  }

  test(`360 closures, keyboard only: a part of a day with the arrow keys and typed times (${lang.code})`, async ({ browser }) => {
    const { cookies: own } = await freshPro(BASE);
    const context = await browser.newContext({ baseURL: BASE, viewport: { width: 360, height: 800 }, locale: "en-US" });
    try {
      await context.addCookies(own);
      const page = await context.newPage();
      await openClosures(page, lang.prefix);

      await tabTo(page, formStart);
      // The two types are one Tab stop; the arrow keys move between them, in the direction of the page.
      await page.keyboard.press(forward);
      await expect(page.getByRole("radio", { name: m.closures.type_part_day_tab })).toHaveAttribute("aria-checked", "true");
      expect(await focusedMatches(page, `${PANEL} [role=radio][aria-checked=true]`), "focus follows the selection").toBe(true);

      await page.keyboard.press("Tab");
      await pickDay(page, `${PANEL} [role=combobox]`, 4);
      await page.keyboard.press("Tab");
      await page.keyboard.type("0900A");
      await expect(page.getByTestId("add-closure-panel").getByRole("textbox", { name: m.closures.field_from, exact: true })).toHaveValue("09:00");
      await tabToField(page, m.closures.field_to);
      await page.keyboard.type("1100A");
      await expect(page.getByTestId("add-closure-panel").getByRole("textbox", { name: m.closures.field_to, exact: true })).toHaveValue("11:00");
      await tabTo(page, `${PANEL} button[type=submit]`);
      await page.keyboard.press(submitKey);

      const row = page.locator("[data-closure-id]");
      await expect(row).toHaveCount(1, SLOW);
      await expect(row).not.toContainText(m.closures.type_whole_day_tab); // a part of a day shows its hours, not "Whole day"
      await expect(page.getByTestId("notice")).toContainText(m.closures.done_added);
      await expect(page.locator(formStart)).toBeFocused();
      await expectSensibleFocus(page, "after adding a part of a day");

      // A range that ends before it starts is refused in words, announced, and focus stays on the form (the button).
      await tabToField(page, m.closures.field_to);
      await page.keyboard.type("0800A");
      await tabTo(page, `${PANEL} button[type=submit]`);
      await page.keyboard.press(submitKey);
      await expect(page.locator('[data-refusal="closure.range"]')).toBeVisible(SLOW);
      await expect(page.locator(`${PANEL} button[type=submit]`)).toBeFocused();
      await expect(page.locator("[data-closure-id]")).toHaveCount(1);
    } finally {
      await context.close();
    }
  });

  test(`768 closures, keyboard only: a weekly day off over a booked session is refused in words and focus stays on the toggle (${lang.code})`, async ({ browser }) => {
    const { pro: own, cookies: ownCookies } = await freshPro(BASE);
    const tuesday = dayAfterNextWeekStart(2);
    await seedSlotsOn(own.id, tuesday, [[10, 0, 60, "confirmed"]]);
    const context = await browser.newContext({ baseURL: BASE, viewport: { width: 768, height: 1024 }, locale: "en-US" });
    try {
      await context.addCookies(ownCookies);
      const page = await context.newPage();
      await openClosures(page, lang.prefix);
      await tabTo(page, '[data-weekday="2"]');
      await page.keyboard.press("Space");
      const refusal = page.locator('[data-refusal="weekday.bookedSlots"]');
      await expect(refusal).toBeVisible(SLOW);
      await expect(refusal).toContainText(/\d/); // it names the date
      await expect(page.locator('[data-weekday="2"]')).toHaveAttribute("aria-pressed", "false");
      await expect(page.locator('[data-weekday="2"]')).toBeFocused();
      await expectSensibleFocus(page, "after a refused weekly toggle");
    } finally {
      await context.close();
    }
  });

  test(`360 short screen: the closures day list opens, scrolls and picks with the keyboard, every option reachable (${lang.code})`, async ({ browser }) => {
    const { cookies: own } = await freshPro(BASE);
    const context = await browser.newContext({ baseURL: BASE, viewport: { width: 360, height: 340 }, locale: "en-US" });
    try {
      await context.addCookies(own);
      const page = await context.newPage();
      await openClosures(page, lang.prefix);
      await tabTo(page, `${PANEL} [role=combobox]`);
      await page.keyboard.press("Enter");
      await expect(page.locator(`${PANEL} [role=combobox][aria-expanded="true"]`)).toBeVisible();
      const hidden: string[] = [];
      for (let i = 1; i <= 12; i++) {
        await page.keyboard.press("ArrowDown");
        const clipped = await page.evaluate(() => {
          const combo = document.querySelector("[data-testid=add-closure-panel] [role=combobox]");
          const id = combo?.getAttribute("aria-activedescendant");
          const el = id ? document.getElementById(id) : null;
          if (!el) return "no highlighted option";
          const r = el.getBoundingClientRect();
          const inside = (box: { top: number; bottom: number }) => r.top >= box.top - 1 && r.bottom <= box.bottom + 1;
          if (!inside({ top: 0, bottom: window.innerHeight })) return "outside the screen";
          for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
            const cs = getComputedStyle(node);
            if (cs.overflowY !== "visible" && !inside(node.getBoundingClientRect())) return `clipped by <${node.tagName.toLowerCase()}>`;
          }
          return "";
        });
        if (clipped) hidden.push(`option ${i + 1}: ${clipped}`);
      }
      expect(hidden).toEqual([]);
      await page.keyboard.press("Enter");
      await expect(page.locator(`${PANEL} [role=combobox][aria-expanded="false"]`)).toBeVisible();
    } finally {
      await context.close();
    }
  });
}

/* A refused add leaves focus on the submit button (the button is natively disabled while it saves, which drops focus). */
for (const lang of LANGS) {
  test(`1280 keyboard only: a refused add keeps focus on the Add button and announces the refusal (${lang.code})`, async ({ browser }) => {
    const context = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 900 }, locale: "en-US" });
    try {
      await context.addCookies(cookies);
      const page = await context.newPage();
      await open(page, lang.prefix, true);
      const scope = '[data-testid="side-panel"]';
      await tabTo(page, `${scope} [role=combobox]`);
      await page.keyboard.press("Tab");
      await page.keyboard.type("1000A");
      for (let n = 0; n < 4 && !(await focusedMatches(page, `${scope} input[type=number]`)); n++) await page.keyboard.press("Tab");
      await page.keyboard.press("Control+A");
      await page.keyboard.type("10"); // a length the rules refuse
      await page.keyboard.press("Tab");
      expect(await focusedMatches(page, `${scope} button[type=submit]`)).toBe(true);
      await page.keyboard.press("Enter");
      await expect(page.locator('[data-refusal]')).toBeVisible(SLOW); // past or duration: either is a refusal
      await expect(page.locator(`${scope} button[type=submit]`)).toBeFocused();
      await expectSensibleFocus(page, "after a refused add");
    } finally {
      await context.close();
    }
  });
}
