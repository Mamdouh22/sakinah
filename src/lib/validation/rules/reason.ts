import type { Result } from "../codes";
import { REASON_MAX, REASON_MIN } from "../limits";

/** The admin's reason or message: 10 to 500 characters after trimming. Shown as written, so nothing else is changed. */
export function reason(value: string): Result {
  const v = value.trim();
  const length = [...v].length;
  if (length < REASON_MIN) return { ok: false, code: "reason.tooShort" };
  if (length > REASON_MAX) return { ok: false, code: "reason.tooLong" };
  return { ok: true, value: v };
}
