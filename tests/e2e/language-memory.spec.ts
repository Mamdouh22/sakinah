import { expect, test, type Browser } from "@playwright/test";

const BASE = "http://localhost:3000";
const englishBrowser = (browser: Browser) => browser.newContext({ locale: "en-US", extraHTTPHeaders: { "Accept-Language": "en-US,en;q=0.9" } });

test.describe("language memory (research R-13)", () => {
  test("1. a fresh English browser opens / in Arabic", async ({ browser }) => {
    const ctx = await englishBrowser(browser);
    const page = await ctx.newPage();
    await page.goto(`${BASE}/`);
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await ctx.close();
  });

  test("2 and 3. choosing English sets the cookie and a new page at / opens in English", async ({ browser }) => {
    const ctx = await englishBrowser(browser);
    const page = await ctx.newPage();
    await page.goto(`${BASE}/`);
    await page.getByRole("radio", { name: "English" }).click();
    await expect(page).toHaveURL(`${BASE}/en`);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    const cookie = (await ctx.cookies(BASE)).find((c) => c.name === "NEXT_LOCALE");
    expect(cookie?.value).toBe("en");

    // step 3: a new page, same context, Accept-Language still ignored: the cookie alone decides
    const second = await ctx.newPage();
    await second.goto(`${BASE}/`);
    await expect(second.locator("html")).toHaveAttribute("lang", "en");
    await expect(second.locator("html")).toHaveAttribute("dir", "ltr");
    await ctx.close();
  });

  test("choosing Arabic again makes / mean Arabic", async ({ browser }) => {
    const ctx = await englishBrowser(browser);
    const page = await ctx.newPage();
    await page.goto(`${BASE}/en`);
    await page.getByRole("radio", { name: "العربية" }).click();
    await expect(page).toHaveURL(`${BASE}/`);
    const second = await ctx.newPage();
    await second.goto(`${BASE}/`);
    await expect(second.locator("html")).toHaveAttribute("lang", "ar");
    await ctx.close();
  });

  test("4. a fresh context with no cookie and an English browser still opens Arabic", async ({ browser }) => {
    const ctx = await englishBrowser(browser);
    const page = await ctx.newPage();
    await page.goto(`${BASE}/`);
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await ctx.close();
  });

  test("5. a cookie holding an unsupported value opens Arabic", async ({ browser }) => {
    const ctx = await englishBrowser(browser);
    await ctx.addCookies([{ name: "NEXT_LOCALE", value: "fr", url: BASE }]);
    const page = await ctx.newPage();
    await page.goto(`${BASE}/`);
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await ctx.close();
  });
});
