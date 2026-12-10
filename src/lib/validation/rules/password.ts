import type { Result } from "../codes";
import { toWesternDigits } from "../normalise-phone";

/**
 * Arabic-Indic (٠-٩) and Eastern Arabic-Indic (۰-۹) digits become Western digits (0-9), so the same password
 * works from any keyboard. Nothing else is changed: no trimming, no case change. Used when a password is set
 * (sign-up, reset), compared (confirmation field) and checked (sign-in).
 */
export function normalisePassword(value: string): string {
  return toWesternDigits(value);
}

/**
 * At least 8 characters, with at least one letter (any script, Arabic included) and one digit. The digit
 * count is done after normalisation. The value returned is the normalised password.
 */
export function password(value: string): Result {
  const normalised = normalisePassword(value);
  if ([...normalised].length < 8) return { ok: false, code: "password.tooShort" };
  if (!/\p{L}/u.test(normalised) || !/[0-9]/.test(normalised)) return { ok: false, code: "password.needsLetterAndDigit" };
  return { ok: true, value: normalised };
}
