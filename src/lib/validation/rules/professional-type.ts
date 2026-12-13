import type { Result } from "../codes";

/** Only `therapist` is accepted on this form. The database enum also holds `psychiatrist` for later (brief section 6). */
export function professionalType(value: string): Result {
  return value === "therapist" ? { ok: true, value } : { ok: false, code: "professionalType.invalid" };
}
