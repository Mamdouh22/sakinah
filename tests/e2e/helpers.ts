import type { Page } from "@playwright/test";

export const VIEWPORTS = [
  { name: "360", width: 360, height: 800 },
  { name: "768", width: 768, height: 1024 },
  { name: "1280", width: 1280, height: 900 },
] as const;

export const LOCALES = [
  { code: "ar", path: "", dir: "rtl" },
  { code: "en", path: "/en", dir: "ltr" },
] as const;

export const PROD_URL = "http://localhost:3100";

export async function hasHorizontalOverflow(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
}
