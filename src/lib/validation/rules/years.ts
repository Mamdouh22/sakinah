import type { Result } from "../codes";
import { YEARS_MAX, YEARS_MIN } from "../limits";
import { toWesternDigits } from "../normalise-phone";

/** A whole number from 0 to 60. Arabic-Indic digits are converted. */
export function years(value: string): Result {
  const v = toWesternDigits(value).trim();
  if (!/^\d{1,3}$/.test(v)) return { ok: false, code: "years.invalid" };
  const n = Number(v);
  return n >= YEARS_MIN && n <= YEARS_MAX ? { ok: true, value: String(n) } : { ok: false, code: "years.invalid" };
}
