import type { Result } from "../codes";
import { normalisePassword } from "./password";

/**
 * The confirmation field must equal the password. Both go through `normalisePassword` first (FR-003a), so a
 * password typed with Arabic-Indic digits matches the same password typed with Western digits.
 * The value returned is the normalised password.
 */
export function passwordConfirm(passwordValue: string, confirmValue: string): Result {
  const a = normalisePassword(passwordValue);
  const b = normalisePassword(confirmValue);
  return a === b ? { ok: true, value: a } : { ok: false, code: "password.mismatch" };
}
