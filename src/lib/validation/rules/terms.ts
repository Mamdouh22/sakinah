import type { Result } from "../codes";

/**
 * Only an explicit tick passes. A tick box posts "on" (a form) or "true" (a script); anything else, including an
 * empty value or a missing field, fails.
 */
export function terms(value: string): Result {
  return value === "on" || value === "true" ? { ok: true, value: "true" } : { ok: false, code: "terms.required" };
}
