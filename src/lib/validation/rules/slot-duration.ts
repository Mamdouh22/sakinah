import type { Result } from "../codes";
import { SLOT_DURATION_MAX, SLOT_DURATION_MIN } from "../limits";

/**
 * A slot's length in whole minutes, from 30 to 120 (FR-002). The only TypeScript-level place this range is checked:
 * `src/lib/availability/slots.ts` calls this function. The database CHECK in drizzle/0009 enforces the same range
 * independently, as defence in depth, not as a second source of the rule.
 */
export function slotDuration(minutes: number): Result {
  return Number.isInteger(minutes) && minutes >= SLOT_DURATION_MIN && minutes <= SLOT_DURATION_MAX
    ? { ok: true, value: String(minutes) }
    : { ok: false, code: "slot.duration" };
}
