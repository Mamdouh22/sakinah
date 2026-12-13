import type { Result } from "../codes";
import { LICENCE_PATTERN } from "../limits";
import { toWesternDigits } from "../normalise-phone";

/** Optional: empty is valid and returns an empty value. Otherwise the pattern must match; the result is upper case. */
export function licence(value: string): Result {
  const v = toWesternDigits(value).trim().toUpperCase();
  if (v === "") return { ok: true, value: "" };
  return LICENCE_PATTERN.test(v) ? { ok: true, value: v } : { ok: false, code: "licence.invalid" };
}
