import { expect, test } from "@playwright/test";

for (const [path, lang, name] of [["/", "ar", "سكينة"], ["/en", "en", "Sakinah"]] as const) {
  test(`home ${path} shows the name, the switcher and one line, and is noindex`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
    await expect(page.getByRole("radiogroup")).toBeVisible();
    await expect(page.locator("main p")).toHaveCount(1);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.locator('a[href*="gallery"]')).toHaveCount(0);
  });
}

test("robots.txt disallows everything while the site is not launched", async ({ request }) => {
  const body = await (await request.get("/robots.txt")).text();
  expect(body).toMatch(/Disallow: \//);
});

test("a first visit opens in Arabic whatever the browser language", async ({ browser }) => {
  const ctx = await browser.newContext({ locale: "en-GB" });
  const page = await ctx.newPage();
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await ctx.close();
});
