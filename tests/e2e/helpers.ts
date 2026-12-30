import type { APIRequestContext, Page } from "@playwright/test";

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

/** Final Slice 005 keyboard/digit proof, alongside each screen's existing axe/target checks. */
export async function bookingKeyboardAndDigits(page: Page) {
  const text = await page.locator("main").innerText();
  if (/[\u0660-\u0669\u06f0-\u06f9]/.test(text)) throw new Error("Booking interface contains non-Western digits.");
  // A read-only owned summary has no controls to tab to.
  if (await page.locator('main a[href],main button:not(:disabled):not([aria-disabled="true"]),main input:not(:disabled),main textarea:not(:disabled)').count() === 0) return;
  for (let n=0;n<60;n++) {
    await page.keyboard.press("Tab");
    const focus = await page.evaluate(() => {
      const el=document.activeElement;
      if (!(el instanceof HTMLElement) || !el.closest("main") || el.getBoundingClientRect().width<2 || el.getBoundingClientRect().height<2) return false;
      const style=getComputedStyle(el);
      return el.matches(":focus-visible") && (parseFloat(style.outlineWidth)>=2 || parseFloat(style.borderWidth)>=2 || style.boxShadow!=="none");
    });
    if(focus)return;
  }
  throw new Error("Keyboard focus did not reach a visible booking control with a focus indicator.");
}

/** Used only by the dedicated, serial DST suite. Both clocks receive the same zoned instant. */
export async function freezeBookingClock(request: APIRequestContext, page: Page, instant: string) {
  const response = await request.post("/api/dev/clock", { data: { instant } });
  if (!response.ok() || (await response.json()).now !== new Date(instant).toISOString()) throw new Error("Isolated test clock did not freeze exactly.");
  await page.clock.setFixedTime(new Date(instant));
}
export async function resetBookingClock(request: APIRequestContext, page: Page) {
  const response = await request.post("/api/dev/clock", { data: { reset: true } });
  if (!response.ok()) throw new Error("Isolated test clock did not reset.");
  await page.clock.setSystemTime(new Date());
}
