import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CLIENT_NAV, PROFESSIONAL_NAV } from "../../src/config/navigation";
import { authEnvIsComplete, authSkipReason } from "./support/accounts";
import { PUBLISHABLE_SKIP, publishableKeyAvailable, signInContextAs } from "./support/session";
import { LOCALES, hasHorizontalOverflow } from "./helpers";

// The area pages are for signed-in people only (US2), so these tests run as a shared test account of the area's role.
// Needs a complete .env.local; the tests skip with a message otherwise.
test.skip(!authEnvIsComplete(), authSkipReason());
test.skip(!publishableKeyAvailable(), PUBLISHABLE_SKIP);

const WIDTHS = [360, 768, 1279, 1280, 1440] as const;
const AREAS = [
  { name: "client", nav: CLIENT_NAV, start: "/client/profile", sidebar: 260 },
  { name: "professional", nav: PROFESSIONAL_NAV, start: "/pro/calendar", sidebar: 240 },
] as const;

async function open(page: Page, path: string, width: number) {
  await signInContextAs(page.context(), /^(\/en)?\/pro(\/|$)/.test(path) ? "professional" : "client");
  await page.setViewportSize({ width, height: 900 });
  await page.goto(path);
  await page.waitForSelector("main");
  await page.waitForFunction(() => Object.keys(document.querySelector("main") ?? {}).some((k) => k.startsWith("__reactFiber")));
  await page.evaluate(() => document.fonts.ready);
}

for (const area of AREAS) {
  for (const loc of LOCALES) {
    for (const width of WIDTHS) {
      const sidebar = width >= 1280;
      const url = `${loc.path}${area.start}`;

      test.describe(`${area.name} shell, ${loc.code}, ${width}px`, () => {
        test.beforeEach(async ({ page }) => open(page, url, width));

        test("sidebar from 1280 at the inline start, bottom bar below", async ({ page }) => {
          await expect(page.locator("html")).toHaveAttribute("dir", loc.dir);
          const side = page.locator('[data-shell="sidebar"]');
          const bar = page.locator('[data-shell="bottom-bar"]');
          if (sidebar) {
            await expect(side).toBeVisible();
            await expect(bar).toBeHidden();
            const [s, m] = [await side.boundingBox(), await page.locator("main").boundingBox()];
            expect(Math.round(s!.width)).toBe(area.sidebar);
            if (loc.dir === "rtl") expect(s!.x).toBeGreaterThan(m!.x); // right in Arabic
            else expect(s!.x).toBeLessThan(m!.x); // left in English
          } else {
            await expect(bar).toBeVisible();
            await expect(side).toBeHidden();
            const box = await bar.boundingBox();
            expect(Math.round(box!.height)).toBeGreaterThanOrEqual(64);
            expect(Math.round(box!.y + box!.height)).toBe(900); // sits on the bottom edge
          }
        });

        test("the bar shows the right entries and the active one is marked", async ({ page }) => {
          const where = sidebar ? '[data-shell="sidebar"]' : '[data-shell="bottom-bar"]';
          const links = page.locator(`${where} a[data-nav]`);
          const wanted = sidebar ? area.nav : area.nav.filter((e) => e.placement === "bar");
          await expect(links).toHaveCount(wanted.length);
          expect(await links.evaluateAll((els) => els.map((e) => e.getAttribute("data-nav")))).toEqual(wanted.map((e) => e.id));
          if (!sidebar && area.name === "professional") {
            await expect(page.locator('[data-shell="bottom-bar"] [data-nav="more"]')).toBeVisible();
          }
          const current = page.locator(`${where} [aria-current="page"]`);
          await expect(current).toHaveCount(1);
          await expect(current).toHaveAttribute("data-nav", area.nav[0].id);
        });

        test("header: switcher from 768, a menu below 768 that holds it", async ({ page }) => {
          const menu = page.locator('[data-shell="menu-button"]');
          const switcher = page.locator('[data-shell="header-switcher"]');
          if (width >= 768) {
            await expect(menu).toBeHidden();
            await expect(switcher.getByRole("radiogroup")).toBeVisible();
          } else {
            await expect(switcher).toBeHidden();
            await expect(menu).toBeVisible();
            await menu.click();
            const dialog = page.getByRole("dialog");
            await expect(dialog).toBeVisible();
            await expect(dialog.getByRole("radiogroup")).toBeVisible();
            const box = await dialog.boundingBox();
            expect(Math.round(box!.y)).toBe(0); // a sheet from the top edge
            await page.keyboard.press("Escape");
            await expect(dialog).toBeHidden();
          }
        });

        test("no sideways scroll, 44px targets, no accessibility violations", async ({ page }) => {
          expect(await hasHorizontalOverflow(page)).toBe(false);
          const small = await page.evaluate(() => {
            const out: string[] = [];
            for (const el of document.querySelectorAll<HTMLElement>("button, a[href], [role=radio]")) {
              const r = el.getBoundingClientRect();
              if (r.width === 0 || r.height === 0 || el.closest("[hidden]")) continue;
              if (el.classList.contains("sr-only")) continue;
              if (r.width < 43.5 || r.height < 43.5) out.push(`${el.getAttribute("data-nav") ?? el.tagName} ${Math.round(r.width)}x${Math.round(r.height)}`);
            }
            return out;
          });
          expect(small).toEqual([]);
          const results = await new AxeBuilder({ page }).analyze();
          expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
        });

        test("keyboard order follows the layout and every stop shows a focus ring", async ({ page, browserName }) => {
          // Playwright's WebKit with the iPhone profile does not move focus with the keyboard (Safari skips links on
          // Tab by default, and Alt+Tab has no effect here), so this check runs on Chromium and Firefox only.
          test.skip(browserName === "webkit", "keyboard focus does not move in Playwright's WebKit iPhone profile");
          const tab = "Tab";
          const bar = area.nav.filter((e) => e.placement === "bar").map((e) => e.id);
          const nav = sidebar ? area.nav.map((e) => e.id) : bar.concat(area.name === "professional" ? ["more"] : []);
          const expected = sidebar
            ? ["skip", "logo", ...nav, "language", "sign-out"]
            : width >= 768
              ? ["skip", "logo", "language", "sign-out", ...nav]
              : ["skip", "logo", "menu-button", ...nav];
          const seen: string[] = [];
          for (let i = 0; i < expected.length; i++) {
            await page.keyboard.press(tab);
            const info = await page.evaluate(() => {
              const el = document.activeElement as HTMLElement;
              const cs = getComputedStyle(el);
              const id = el.getAttribute("data-nav") ?? el.getAttribute("data-shell") ?? (el.getAttribute("role") === "radio" ? "language" : (el.getAttribute("data-testid") ?? el.tagName));
              return { id, outline: parseFloat(cs.outlineWidth) > 0 && cs.outlineStyle !== "none" };
            });
            seen.push(info.id);
            expect(info.outline, `focus ring on ${info.id}`).toBe(true);
          }
          expect(seen).toEqual(expected);
        });
      });
    }
  }
}

test.describe("professional More sheet", () => {
  for (const loc of LOCALES) {
    test(`holds the other five entries, marks the active one and closes (${loc.code})`, async ({ page }) => {
      await open(page, `${loc.path}/pro/billing`, 360);
      const more = page.locator('[data-shell="bottom-bar"] [data-nav="more"]');
      await expect(more).toHaveAttribute("aria-current", "true"); // billing is inside More
      await expect(page.locator('[data-shell="bottom-bar"] a[aria-current="page"]')).toHaveCount(0);
      await more.click();
      const sheet = page.getByRole("dialog");
      await expect(sheet).toBeVisible();
      const ids = await sheet.locator("a[data-nav]").evaluateAll((els) => els.map((e) => e.getAttribute("data-nav")));
      expect(ids).toEqual(PROFESSIONAL_NAV.filter((e) => e.placement === "more").map((e) => e.id));
      await expect(sheet.locator('[aria-current="page"]')).toHaveAttribute("data-nav", "billing");
      // selecting an entry navigates and closes the sheet
      await sheet.locator('a[data-nav="hours"]').click();
      await expect(page).toHaveURL(new RegExp(`${loc.path}/pro/hours$`), { timeout: 30_000 }); // the first visit compiles the page in development
      await expect(sheet).toBeHidden();
      await expect(more).toHaveAttribute("aria-current", "true");
      // Escape and the overlay close it
      await more.click();
      await page.keyboard.press("Escape");
      await expect(sheet).toBeHidden();
      await more.click();
      await page.mouse.click(180, 20);
      await expect(sheet).toBeHidden();
    });

    test(`More is not active on a bar page (${loc.code})`, async ({ page }) => {
      await open(page, `${loc.path}/pro/bookings`, 768);
      await expect(page.locator('[data-shell="bottom-bar"] [data-nav="more"]')).not.toHaveAttribute("aria-current", "true");
    });
  }
});

test("the active entry is marked in the sidebar on a More page", async ({ page }) => {
  await open(page, "/en/pro/billing", 1280);
  await expect(page.locator('[data-shell="sidebar"] [aria-current="page"]')).toHaveAttribute("data-nav", "billing");
});

test("the language switcher in the header keeps the page", async ({ page }) => {
  await open(page, "/client/favorites", 1280);
  await page.locator('[data-shell="header-switcher"]').getByRole("radio", { name: "English" }).click();
  await expect(page).toHaveURL(/\/en\/client\/favorites$/);
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.locator('[data-shell="sidebar"] [aria-current="page"]')).toHaveAttribute("data-nav", "favorites");
});

test("sidebar labels follow the approved copy", async ({ page }) => {
  await open(page, "/pro/calendar", 1280);
  const side = page.locator('[data-shell="sidebar"]');
  await expect(side.locator('[data-nav="bookings"] [data-label]')).toHaveText("الحجوزات والإيصالات");
  await expect(side.locator('[data-nav="clients"] [data-label]')).toHaveText("العملاء");
  await open(page, "/pro/calendar", 768);
  await expect(page.locator('[data-shell="bottom-bar"] [data-nav="bookings"] [data-label]')).toHaveText("الحجوزات");
});

test("every shell page renders its heading and placeholder", async ({ page }) => {
  for (const e of [...CLIENT_NAV, ...PROFESSIONAL_NAV]) {
    await open(page, `/en${e.href}`, 1280);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // /pro/hours is the real availability screen since slice 004, no longer a placeholder: it has its own e2e (availability.spec.ts).
    if (e.href !== "/pro/hours") await expect(page.locator("main p")).toHaveCount(1);
  }
});
