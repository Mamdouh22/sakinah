import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

// SC-004 is about a real build. Set SPEED_BASE_URL to a production-mode build with VERCEL_ENV=preview
// (where the gallery is enabled) to hold it to 1 second. Against the development server the page is
// unminified and rendered on demand, so the budget is relaxed and only correctness is held tight.
const BASE = process.env.SPEED_BASE_URL;
const BUDGET_MS = BASE ? 1000 : 5000;

type Tree = { [k: string]: string | Tree };
const strings = (o: Tree, out: string[] = []): string[] => {
  for (const v of Object.values(o)) {
    if (typeof v === "string") out.push(v);
    else strings(v, out);
  }
  return out;
};
const load = (l: string) => JSON.parse(readFileSync(`messages/${l}.json`, "utf8")) as Tree;
// Strings that are legitimately the same in both languages (for example each language's own name).
const same = new Set(strings(load("ar")).filter((s) => strings(load("en")).includes(s)));
const only = (from: string) => strings(load(from)).filter((s) => !same.has(s) && !/[{}]/.test(s));

for (const [from, to, toDir] of [["ar", "en", "ltr"], ["en", "ar", "rtl"]] as const) {
  test(`switching ${from} to ${to} on the gallery is quick and leaves no ${from} text`, async ({ page, request }) => {
    // Warm the target page so the development server's first compile is not counted (SC-004 is about the switch).
    await request.get(`${BASE ?? "http://localhost:3000"}${to === "en" ? "/en/gallery" : "/gallery"}`);
    await page.goto(`${BASE ?? ""}${from === "ar" ? "/gallery" : "/en/gallery"}`);
    await page.waitForSelector("[data-gallery-section]");
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => Object.keys(document.querySelector("main") ?? {}).some((k) => k.startsWith("__reactFiber")));
    // Time the switch inside the page, from the click event to the lang attribute changing,
    // so the measure does not include the test tool's own click and polling overhead.
    await page.evaluate(() => {
      const w = window as unknown as { __t0?: number; __t1?: number };
      document.addEventListener("click", () => { w.__t0 = performance.now(); }, { capture: true, once: true });
      const first = document.documentElement.lang;
      new MutationObserver((_, o) => {
        if (document.documentElement.lang !== first) { w.__t1 = performance.now(); o.disconnect(); }
      }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang", "dir"] });
    });
    await page.getByRole("radio", { name: to === "en" ? "English" : "العربية" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", to, { timeout: BUDGET_MS * 3 });
    await expect(page.locator("html")).toHaveAttribute("dir", toDir, { timeout: BUDGET_MS * 3 });
    const ms = await page.evaluate(() => {
      const w = window as unknown as { __t0?: number; __t1?: number };
      return (w.__t1 ?? NaN) - (w.__t0 ?? NaN);
    });
    console.log("SWITCH_MS", from, to, Math.round(ms));
    expect(ms).toBeLessThan(BUDGET_MS);

    const leftovers = await page.evaluate((old) => {
      const found: string[] = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const text = n.textContent?.trim();
        const el = n.parentElement;
        if (!text || !el || el.closest("script, style") || !el.checkVisibility?.()) continue;
        if (old.includes(text)) found.push(text);
      }
      return found;
    }, only(from));
    expect(leftovers).toEqual([]);
  });
}
