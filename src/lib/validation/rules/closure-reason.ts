import type { Result } from "../codes";
import { CLOSURE_REASON_MAX } from "../limits";

/**
 * The private reason on a day off or block (FR-010, FR-016): optional, so empty is fine and means "no reason" (the value is
 * an empty string). Longer than `CLOSURE_REASON_MAX` characters after trimming is refused. The text is kept as written.
 */
export function closureReason(value: string): Result {
  const v = value.trim();
  return [...v].length > CLOSURE_REASON_MAX ? { ok: false, code: "closure.reason" } : { ok: true, value: v };
}
