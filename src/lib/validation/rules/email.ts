import type { Result } from "../codes";

// One @, a non-empty local part, and a dotted domain whose labels are all non-empty. No spaces anywhere.
const EMAIL = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;

export function email(value: string): Result {
  const v = value.trim();
  return EMAIL.test(v) ? { ok: true, value: v } : { ok: false, code: "email.invalid" };
}
