import { describe, expect, it } from "vitest";
import { assertPiastres, formatMoney, formatMoneyCompact, formatPounds, poundsToPiastres } from "@/lib/money";

const currency = { ar: "جنيه", en: "EGP" } as const;
const compactCurrency = { ar: "ج.م", en: "EGP" } as const;

describe("money (data-model.md Money amount.piastres)", () => {
  it("accepts zero, one piastre and very large safe integers", () => {
    expect(() => assertPiastres(0)).not.toThrow();
    expect(() => assertPiastres(1)).not.toThrow();
    expect(() => assertPiastres(Number.MAX_SAFE_INTEGER)).not.toThrow();
  });

  it("rejects non-integers and unsafe integers", () => {
    for (const bad of [0.5, 13500.1, NaN, Infinity, Number.MAX_SAFE_INTEGER + 2]) {
      expect(() => assertPiastres(bad)).toThrow(RangeError);
    }
    expect(() => formatMoney(10.5, "en", currency.en)).toThrow(RangeError);
  });

  it("converts every whole pound from 0 to 100000 exactly and back", () => {
    for (let pounds = 0; pounds <= 100000; pounds++) {
      const piastres = poundsToPiastres(String(pounds));
      expect(piastres).toBe(pounds * 100);
      expect(formatPounds(piastres).replace(/,/g, "")).toBe(String(pounds));
    }
  });

  it("parses decimal strings without floating point error", () => {
    expect(poundsToPiastres("135")).toBe(13500);
    expect(poundsToPiastres("135.5")).toBe(13550);
    expect(poundsToPiastres("135.50")).toBe(13550);
    expect(poundsToPiastres("0.29")).toBe(29);
    expect(poundsToPiastres("19.99")).toBe(1999);
    expect(poundsToPiastres("-1.05")).toBe(-105);
  });

  it("rejects text that is not a pound amount", () => {
    for (const bad of ["", "abc", "1.234", "1,5", "١٣٥", "1e3", "--1"]) {
      expect(() => poundsToPiastres(bad)).toThrow(RangeError);
    }
  });

  it("formats Arabic with the word جنيه and Western digits", () => {
    expect(formatMoney(13500, "ar", currency.ar)).toBe("135 جنيه");
    expect(formatMoney(0, "ar", currency.ar)).toBe("0 جنيه");
    expect(formatMoney(1, "ar", currency.ar)).toBe("0.01 جنيه");
    expect(formatMoney(123456700, "ar", currency.ar)).toBe("1,234,567 جنيه");
    expect(formatMoney(13550, "ar", currency.ar)).toBe("135.50 جنيه");
  });

  it("formats English as EGP", () => {
    expect(formatMoney(13500, "en", currency.en)).toBe("EGP 135");
    expect(formatMoney(1, "en", currency.en)).toBe("EGP 0.01");
  });

  it("uses ج.م only in the compact Arabic variant; English stays EGP", () => {
    expect(formatMoneyCompact(13500, "ar", compactCurrency.ar)).toBe("135 ج.م");
    expect(formatMoneyCompact(13500, "en", compactCurrency.en)).toBe("EGP 135");
    expect(formatMoney(13500, "ar", currency.ar)).not.toContain("ج.م");
  });

  it("shows negative amounts (reversals) with a sign", () => {
    expect(formatMoney(-13500, "en", currency.en)).toBe("EGP -135");
    expect(formatMoney(-13500, "ar", currency.ar)).toBe("-135 جنيه");
  });

  it("never produces Arabic-Indic digits", () => {
    expect(formatMoney(987654321, "ar", currency.ar)).toMatch(/^[0-9,.\sجنيه]+$/);
  });
});
