import type { Result } from "../codes";

/** At least 8 characters, with at least one letter and one digit. The value is never trimmed or changed. */
export function password(value: string): Result {
  if ([...value].length < 8) return { ok: false, code: "password.tooShort" };
  if (!/\p{L}/u.test(value) || !/\p{Nd}/u.test(value)) return { ok: false, code: "password.needsLetterAndDigit" };
  return { ok: true, value };
}
