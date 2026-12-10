import { expect, test, type Page } from "@playwright/test";
import { LOCALES } from "./helpers";

async function open(page: Page, path: string) {
  await page.goto(`${path}/gallery`);
  await page.waitForSelector("[data-gallery-section]");
  await page.waitForFunction(() => Object.keys(document.querySelector("main") ?? {}).some((k) => k.startsWith("__reactFiber")));
}

for (const loc of LOCALES) {
  test.describe(`gallery money and time in ${loc.code}`, () => {
    test("amounts are written with the right currency wording", async ({ page }) => {
      await open(page, loc.path);
      const items = page.locator('[data-gallery-state="moneyTime:money"] li');
      const texts = await items.allTextContents();
      const expected = loc.code === "ar" ? ["0 جنيه", "135 جنيه", "135.50 جنيه", "1,250,000 جنيه"] : ["EGP 0", "EGP 135", "EGP 135.50", "EGP 1,250,000"];
      expect(texts).toEqual(expected);
      for (const t of texts) expect(t).not.toContain("ج.م"); // the compact form never appears outside the price field
    });

    test("the price field shows the compact form, and only there", async ({ page }) => {
      await open(page, loc.path);
      const box = page.locator('[data-gallery-state="moneyTime:priceField"]');
      const input = box.locator("input");
      await expect(input).toHaveValue(loc.code === "ar" ? "135 ج.م" : "EGP 135");
      // typing shows the plain number; leaving formats it again, stored as whole piastres
      await input.focus();
      await expect(input).toHaveValue("135");
      await input.fill("250.5");
      await input.blur();
      await expect(input).toHaveValue(loc.code === "ar" ? "250.50 ج.م" : "EGP 250.50");
      await expect(input).toHaveAttribute("data-piastres", "25050");
      // Arabic digits are accepted
      await input.focus();
      await input.fill("٩٩");
      await input.blur();
      await expect(input).toHaveAttribute("data-piastres", "9900");
      // a bad amount shows the message and keeps what was typed
      await input.focus();
      await input.fill("abc");
      await input.blur();
      await expect(input).toHaveAttribute("aria-invalid", "true");
      await expect(input).toHaveValue("abc");
    });

    test("«ج.م» appears nowhere on the page except inside the price field", async ({ page }) => {
      await open(page, loc.path);
      const outside = await page.evaluate(() => {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let n = 0;
        for (let node = walker.nextNode(); node; node = walker.nextNode()) if (node.textContent?.includes("ج.م")) n++;
        return n;
      });
      expect(outside).toBe(0); // input values are not text nodes
    });

    test("a time inside Arabic or English text reads left to right", async ({ page }) => {
      await open(page, loc.path);
      for (const id of ["time-range", "deadline"]) {
        const ltr = page.locator(`[data-testid="${id}"] [dir="ltr"]`);
        await expect(ltr).toHaveCount(1);
        expect(await ltr.evaluate((el) => getComputedStyle(el).direction)).toBe("ltr");
      }
      // within the range, the start time sits to the left of the end time in both languages
      const order = await page.locator('[data-testid="time-range"] [dir="ltr"]').evaluate((el) => {
        const text = el.firstChild as Text;
        const at = (i: number) => {
          const r = document.createRange();
          r.setStart(text, i);
          r.setEnd(text, i + 1);
          return r.getBoundingClientRect().left;
        };
        return { first: at(0), last: at((text.textContent ?? "").length - 1), text: text.textContent };
      });
      expect(order.first).toBeLessThan(order.last);
      expect(order.text).toMatch(/^10:00 (ص|AM) – 10:50 (ص|AM)$/);
      await expect(page.locator('[data-testid="deadline"] [dir="ltr"]')).toHaveText(loc.code === "ar" ? "10:00 م" : "10:00 PM");
    });
  });
}
