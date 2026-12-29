/**
 * Money is whole piastres (100 piastres = 1 pound, currency EGP). Never floating point.
 * data-model.md `Money amount.piastres`.
 */
import type { Locale } from "@/i18n/routing";

export type Piastres = number;

export function assertPiastres(value: number): asserts value is Piastres {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`Money must be a safe integer number of piastres, got ${value}`);
  }
}

/** Parses a decimal string in pounds ("135", "135.5", "135.50") into piastres, with no floating point. */
export function poundsToPiastres(text: string): Piastres {
  const match = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) throw new RangeError(`Not a pound amount: "${text}"`);
  const [, sign, whole, fraction = ""] = match;
  const piastres = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  const signed = sign ? -piastres : piastres;
  assertPiastres(signed);
  return signed === 0 ? 0 : signed;
}

function group(wholePounds: number): string {
  return String(wholePounds).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** "135" or "135.50": Western digits, comma grouping, piastres only when non-zero. */
export function formatPounds(piastres: Piastres): string {
  assertPiastres(piastres);
  const abs = Math.abs(piastres);
  const whole = Math.floor(abs / 100);
  const cents = abs % 100;
  const body = cents === 0 ? group(whole) : `${group(whole)}.${String(cents).padStart(2, "0")}`;
  return piastres < 0 ? `-${body}` : body;
}

/** Arabic: "135 جنيه". English: "EGP 135". */
export function formatMoney(piastres: Piastres, locale: Locale, currencyLabel: string): string {
  const amount = formatPounds(piastres);
  return locale === "ar" ? `${amount} ${currencyLabel}` : `${currencyLabel} ${amount}`;
}

/** Compact variant, used only inside the price entry field. The translated label is supplied by the caller. */
export function formatMoneyCompact(piastres: Piastres, locale: Locale, currencyLabel: string): string {
  const amount = formatPounds(piastres);
  return locale === "ar" ? `${amount} ${currencyLabel}` : `${currencyLabel} ${amount}`;
}
