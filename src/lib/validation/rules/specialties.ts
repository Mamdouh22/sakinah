import { isSpecialtyCode } from "@/lib/onboarding/specialties";
import type { Result } from "../codes";
import { SPECIALTIES_MAX, SPECIALTIES_MIN } from "../limits";

/** Takes the chosen codes joined by commas. 1 to 5 codes, each from the fixed list; a repeated code counts once. */
export function specialties(value: string): Result {
  const codes = [...new Set(value.split(",").map((c) => c.trim()).filter(Boolean))];
  if (codes.length < SPECIALTIES_MIN) return { ok: false, code: "specialties.required" };
  if (codes.length > SPECIALTIES_MAX) return { ok: false, code: "specialties.tooMany" };
  if (!codes.every(isSpecialtyCode)) return { ok: false, code: "specialties.unknown" };
  return { ok: true, value: codes.join(",") };
}
