import { test, type Page } from "@playwright/test";
import { authEnvIsComplete, authSkipReason, createTestAccount, seedAppSession, type TestAccount } from "./support/accounts";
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

const BASE = "http://localhost:3000";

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
      const target = dayAfterNextWeekStart(7 * (weeksAhead - 1) + 3 + (wide ? 0 : 1));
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
        await pickDay(page, `${scope} [role=combobox]`, wide ? 3 : 0);
        await fillFormAndFocusSubmit(page, scope, { start: m.availability.field_start, submit: m.availability.add_slot_submit });
        await page.keyboard.press("Enter");
        await expect(slot).toHaveCount(1, SLOW);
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
