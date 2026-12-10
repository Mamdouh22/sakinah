import { directionOf, isLocale } from "@/i18n/routing";

/**
 * Typed emails, numbers and passwords are always left to right (G31), so the input carries dir="ltr".
 * The value still sits at the start edge of the page: the right edge in Arabic, the left edge in English.
 * Inside a left-to-right input, `text-end` is the right edge and `text-start` the left edge.
 */
export function ltrValueClass(locale: string): string {
  return isLocale(locale) && directionOf(locale) === "rtl" ? "text-end" : "text-start";
}
