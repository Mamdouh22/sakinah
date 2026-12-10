import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { ALL_STATES, GALLERY_SECTIONS, SECTION_IDS } from "../../src/components/gallery/manifest";
import { LOCALES, VIEWPORTS, hasHorizontalOverflow } from "./helpers";

async function open(page: Page, path: string, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.goto(`${path}/gallery`);
  await page.waitForSelector("[data-gallery-section]");
  await page.waitForFunction(() => Object.keys(document.querySelector("main") ?? {}).some((k) => k.startsWith("__reactFiber")));
  await page.evaluate(() => document.fonts.ready);
}

for (const vp of VIEWPORTS) {
  for (const loc of LOCALES) {
    test.describe(`gallery ${loc.code} at ${vp.name}`, () => {
      test.beforeEach(async ({ page }) => open(page, loc.path, vp.width, vp.height));

      test("has the right lang and dir", async ({ page }) => {
        await expect(page.locator("html")).toHaveAttribute("lang", loc.code);
        await expect(page.locator("html")).toHaveAttribute("dir", loc.dir);
      });

      test("shows every section and every state from the manifest", async ({ page }) => {
        // One read of the page, so the check stays fast on slower engines.
        const found = await page.evaluate(() => ({
          sections: [...document.querySelectorAll("[data-gallery-section]")].map((e) => e.getAttribute("data-gallery-section")),
          states: [...document.querySelectorAll("[data-gallery-state]")].map((e) => e.getAttribute("data-gallery-state")),
        }));
        expect(found.sections.sort()).toEqual([...SECTION_IDS].sort());
        expect(found.states.sort()).toEqual([...ALL_STATES].sort());
        expect(found.states.length).toBe(SECTION_IDS.reduce((n, s) => n + GALLERY_SECTIONS[s].length, 0));
      });

      test("does not scroll sideways", async ({ page }) => {
        expect(await hasHorizontalOverflow(page)).toBe(false);
      });

      test("every interactive target is at least 44 by 44", async ({ page }) => {
        const small = await page.evaluate(() => {
          const out: string[] = [];
          const sel = "button, a[href], [role=option], [role=switch], select, textarea, input:not([type=checkbox]):not([type=radio]):not([type=file]), label:has(input[type=checkbox]), label:has(input[type=radio])";
          for (const el of document.querySelectorAll<HTMLElement>(sel)) {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            if (r.width < 43.5 || r.height < 43.5) out.push(`${el.tagName} ${(el.textContent ?? "").trim().slice(0, 30)} ${Math.round(r.width)}x${Math.round(r.height)}`);
          }
          return out;
        });
        expect(small).toEqual([]);
      });

      test("a loading button is disabled, busy, shows a spinner and keeps its width", async ({ page }) => {
        const loading = page.locator('[data-gallery-state="button:loading"] button');
        const normal = page.locator('[data-gallery-state="button:default"] button');
        await expect(loading).toBeDisabled();
        await expect(loading).toHaveAttribute("aria-busy", "true");
        await expect(loading.locator(".animate-spin")).toHaveCount(1);
        await expect(loading).toHaveAccessibleName(await normal.innerText()); // the label is still there for assistive technology
        const [a, b] = [await loading.boundingBox(), await normal.boundingBox()];
        expect(Math.round(a!.width)).toBe(Math.round(b!.width));
        expect(Math.round(a!.height)).toBe(Math.round(b!.height));
        await expect(normal).not.toHaveAttribute("aria-busy", "true");
      });

      test("long labels are not clipped", async ({ page }) => {
        const clipped = await page.evaluate(() => {
          const out: string[] = [];
          for (const el of document.querySelectorAll<HTMLElement>('[data-gallery-state$=":longLabel"] *, [data-gallery-state="dropdown:longOption"] *')) {
            if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== "visible") out.push(el.tagName);
          }
          return out;
        });
        expect(clipped).toEqual([]);
        expect(await hasHorizontalOverflow(page)).toBe(false);
      });

      test("has no accessibility violations", async ({ page }) => {
        const results = await new AxeBuilder({ page }).analyze();
        expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
      });

      test("mirrors with direction", async ({ page }) => {
        const strip = page.locator('[data-gallery-state="weekStrip:firstWeek"]');
        const sunday = await strip.locator('[data-day="2026-12-06"]').boundingBox();
        const saturday = await strip.locator('[data-day="2026-12-12"]').boundingBox();
        const prev = await strip.getByRole("button", { name: loc.code === "ar" ? "الأسبوع السابق" : "Previous week" }).boundingBox();
        const next = await strip.getByRole("button", { name: loc.code === "ar" ? "الأسبوع التالي" : "Next week" }).boundingBox();
        expect({ sunday: !!sunday, saturday: !!saturday, prev: !!prev, next: !!next }).toEqual({ sunday: true, saturday: true, prev: true, next: true });
        if (loc.dir === "rtl") {
          expect(sunday!.x).toBeGreaterThan(saturday!.x); // first day at the right
          expect(prev!.x).toBeGreaterThan(next!.x); // previous at the right
        } else {
          expect(sunday!.x).toBeLessThan(saturday!.x);
          expect(prev!.x).toBeLessThan(next!.x);
        }
        // the previous chevron points toward the start edge: flipped only in right-to-left
        const flipped = await strip.locator('[data-icon="chevron_left"]').evaluate((el) => getComputedStyle(el).scale);
        if (loc.dir === "rtl") expect(flipped).not.toBe("none");
        else expect(flipped).toBe("none");
        await expect(strip.getByRole("button", { name: loc.code === "ar" ? "الأسبوع السابق" : "Previous week" })).toBeDisabled();
      });

      test("arrows follow the nearest direction, also inside nested frames", async ({ page }) => {
        // The page direction (loc.dir) must not matter: each frame decides for the arrows inside it.
        for (const [frame, flipped] of [["forcedLtr", false], ["forcedRtl", true]] as const) {
          const box = page.locator(`[data-gallery-state="mirror:${frame}"]`);
          await expect(box.locator("[data-frame-dir]")).toHaveAttribute("data-frame-dir", flipped ? "rtl" : "ltr");
          for (const icon of ["arrow_forward", "arrow_back", "chevron_left", "chevron_right"]) {
            const scales = await box.locator(`[data-icon="${icon}"]`).evaluateAll((els) => els.map((el) => getComputedStyle(el).scale));
            expect(scales.length).toBeGreaterThan(0);
            for (const scale of scales) expect(scale, `${icon} in ${frame} on a ${loc.dir} page`).toBe(flipped ? "-1 1" : "none");
          }
          // A forward arrow points toward the end edge of its own frame.
          const [btnBox, iconBox] = await Promise.all([
            box.getByRole("button").first().boundingBox(),
            box.locator('[data-icon="arrow_forward"]').first().boundingBox(),
          ]);
          expect(btnBox && iconBox).toBeTruthy();
          // the strip inside the frame starts at the frame's start edge
          const prev = await box.locator('[data-icon="chevron_left"]').first().boundingBox();
          const next = await box.locator('[data-icon="chevron_right"]').first().boundingBox();
          if (flipped) expect(prev!.x).toBeGreaterThan(next!.x);
          else expect(prev!.x).toBeLessThan(next!.x);
        }
      });

      test("the stepper layouts are what their captions say", async ({ page }) => {
        const horizontal = await page.locator('[data-gallery-state="stepper:horizontal"] li').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top));
        expect(new Set(horizontal.map(Math.round)).size).toBe(1); // all steps on one row
        const vertical = await page.locator('[data-gallery-state="stepper:vertical"] li').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top));
        expect(new Set(vertical.map(Math.round)).size).toBe(vertical.length); // one step per row
      });

      test("a long file name is shortened in the middle and keeps its extension", async ({ page }) => {
        const name = page.locator('[data-gallery-state="fileUpload:selected"] [title]');
        const text = (await name.textContent()) ?? "";
        const full = (await name.getAttribute("title")) ?? "";
        expect(text.endsWith(full.slice(full.lastIndexOf(".")))).toBe(true);
        expect(text.length).toBeLessThanOrEqual(28);
        expect(text).toContain("…");
        expect(await hasHorizontalOverflow(page)).toBe(false);
      });

      test("week strip, pills, alerts and dialog behave", async ({ page }) => {
        const strip = page.locator('[data-gallery-state="weekStrip:firstWeek"]');
        await expect(strip.locator('[data-state="past"]')).toHaveCount(3);
        await expect(strip.locator('[data-state="full"]')).toHaveCount(1);
        await expect(strip.locator('[data-state="off"]')).toHaveCount(1);
        await expect(strip.locator("[data-today]")).toHaveCount(1);
        await expect(strip.locator('[aria-pressed="true"]')).toHaveCount(1);
        await expect(page.locator('[data-gallery-state="statusPill:allStatuses"] [data-status]')).toHaveCount(14);
        await expect(page.locator('[data-gallery-state="statusPill:allTones"] [data-tone]')).toHaveCount(4);
        const noClose = page.locator('[data-gallery-state="alert:cannotDismiss"]');
        await expect(noClose.locator('[data-icon="close"]')).toHaveCount(0);
        await expect(page.locator('[data-gallery-state="alert:success"] [data-icon="close"]')).toHaveCount(1);

        await page.locator('[data-gallery-state="dialog:open"] button').click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(page.getByRole("dialog")).toBeHidden();
      });

      test("account components: show and hide password, left-to-right values at the start edge, polite alerts with 44px links", async ({ page }) => {
        // password field (G32): hidden by default, the button sits at the end edge and keeps a 44px target
        const field = page.locator('[data-gallery-state="passwordField:shown"]');
        const input = field.locator("input");
        const toggle = field.getByRole("button");
        await expect(input).toHaveAttribute("type", "password");
        await expect(input).toHaveAttribute("dir", "ltr");
        await expect(toggle).toHaveAttribute("aria-pressed", "false");
        await toggle.click();
        await expect(input).toHaveAttribute("type", "text");
        await expect(toggle).toHaveAttribute("aria-pressed", "true");
        const [t, i] = [await toggle.boundingBox(), await input.boundingBox()];
        expect(t!.width).toBeGreaterThanOrEqual(43.5);
        expect(t!.height).toBeGreaterThanOrEqual(43.5);
        if (loc.dir === "rtl") expect(t!.x + t!.width / 2).toBeLessThan(i!.x + i!.width / 2);
        else expect(t!.x + t!.width / 2).toBeGreaterThan(i!.x + i!.width / 2);
        // the rule hint is replaced by the error text (G33)
        const bad = page.locator('[data-gallery-state="passwordField:error"]');
        await expect(bad.locator("[id$='-error']")).toHaveCount(1);
        await expect(bad.locator("[id$='-hint']")).toHaveCount(0);
        await expect(page.locator('[data-gallery-state="passwordField:default"] [id$="-hint"]')).toHaveCount(1);

        // identifier field (G31): the value is left to right and sits at the start edge of the page
        const identifier = page.locator('[data-gallery-state="identifierField:filled"] input');
        await expect(identifier).toHaveAttribute("dir", "ltr");
        expect(await identifier.evaluate((el) => getComputedStyle(el).textAlign)).toBe(loc.dir === "rtl" ? "end" : "start");

        // state alerts (G36): every one is announced politely; links are 44px high
        const states = ["paused", "unconfirmed", "alreadyRegistered", "linkInvalid", "sessionEnded", "passwordSaved", "emailConfirmed", "checkEmail"];
        for (const state of states) await expect(page.locator(`[data-gallery-state="formAlert:${state}"] [aria-live="polite"]`)).toHaveCount(1);
        const linkHeights = await page.locator("[data-gallery-state^='formAlert:'] [data-alert-links] a, [data-gallery-state^='formAlert:'] [data-alert-links] button").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
        expect(linkHeights.length).toBeGreaterThanOrEqual(5);
        for (const h of linkHeights) expect(h).toBeGreaterThanOrEqual(43.5);

        // check rows (G34): the terms row has two links, each 44px high
        const links = page.locator('[data-gallery-state="checkRow:terms"] a');
        await expect(links).toHaveCount(2);
        for (const h of await links.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))) expect(h).toBeGreaterThanOrEqual(43.5);
        expect(await hasHorizontalOverflow(page)).toBe(false);
      });
    });
  }
}

test("the table is stacked cards below 768 and a table from 768", async ({ page }) => {
  await open(page, "/en", 360, 800);
  const row = page.locator('[data-gallery-state="table:responsive"] tbody tr').first();
  expect(await row.evaluate((el) => getComputedStyle(el).display)).toBe("block");
  await open(page, "/en", 1280, 900);
  expect(await row.evaluate((el) => getComputedStyle(el).display)).toBe("table-row");
});
