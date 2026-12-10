import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { LOCALES } from "./helpers";

type Msgs = { email: { invalid: string }; mobile: { invalid: string }; loginIdentifier: { invalid: string }; password: { tooShort: string } };
const messages = (l: string): Msgs => JSON.parse(readFileSync(`messages/${l}.json`, "utf8")).validation;

async function open(page: Page, path: string) {
  await page.goto(`${path}/gallery`);
  await page.waitForSelector("[data-gallery-section]");
  await page.waitForFunction(() => Object.keys(document.querySelector("main") ?? {}).some((k) => k.startsWith("__reactFiber")));
}

const CASES = [
  { state: "email", bad: "not-an-email", good: "name@example.com", message: (m: Msgs) => m.email.invalid },
  { state: "mobile", bad: "01312345678", good: "٠١٠١٢٣٤٥٦٧٨", message: (m: Msgs) => m.mobile.invalid },
  { state: "loginIdentifier", bad: "hello world", good: "+201012345678", message: (m: Msgs) => m.loginIdentifier.invalid },
  { state: "password", bad: "abc", good: "abcdefg1", message: (m: Msgs) => m.password.tooShort },
] as const;

for (const loc of LOCALES) {
  test.describe(`gallery validation in ${loc.code}`, () => {
    for (const c of CASES) {
      test(`${c.state}: nothing on the first keystroke, the ${loc.code} message after leaving the field`, async ({ page }) => {
        await open(page, loc.path);
        const box = page.locator(`[data-gallery-state="validation:${c.state}"]`);
        const input = box.locator("input");
        const expected = c.message(messages(loc.code));

        await input.pressSequentially(c.bad[0]);
        await expect(box.getByText(expected)).toHaveCount(0); // first keystroke: no error
        await input.pressSequentially(c.bad.slice(1));
        await expect(box.getByText(expected)).toHaveCount(0); // still typing: no error
        await input.blur();
        await expect(box.getByText(expected)).toBeVisible(); // after leaving: the message in this language
        await expect(input).toHaveAttribute("aria-invalid", "true");

        await input.fill(c.good);
        await expect(box.getByText(expected)).toHaveCount(0); // a valid value clears it
        await expect(input).not.toHaveAttribute("aria-invalid", "true");
      });
    }

    test("the other language's message never appears", async ({ page }) => {
      await open(page, loc.path);
      const other = messages(loc.code === "ar" ? "en" : "ar");
      const box = page.locator('[data-gallery-state="validation:email"]');
      await box.locator("input").fill("x");
      await box.locator("input").blur();
      await expect(box.getByText(other.email.invalid)).toHaveCount(0);
    });
  });
}
