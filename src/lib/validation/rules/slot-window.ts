import type { Result } from "../codes";
import { SLOT_STEP_MINUTES, SLOT_WINDOW_END_MINUTE, SLOT_WINDOW_START_MINUTE } from "../limits";

/**
 * The start time of a slot, as Africa/Cairo wall-clock hour and minute: from 06:00 to 22:00, on a 15-minute boundary
 * (FR-003). The only place this condition is checked: `src/lib/availability/slots.ts` calls this function and never
 * re-derives the window or the step (Constitution VI). The window is checked first, so a time outside it is always
 * reported as outside it, even when it is also off the 15-minute step.
 */
export function slotWindow(hour: number, minute: number): Result {
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return { ok: false, code: "slot.window" };
  }
  const minuteOfDay = hour * 60 + minute;
  if (minuteOfDay < SLOT_WINDOW_START_MINUTE || minuteOfDay > SLOT_WINDOW_END_MINUTE) return { ok: false, code: "slot.window" };
  if (minuteOfDay % SLOT_STEP_MINUTES !== 0) return { ok: false, code: "slot.step" };
  return { ok: true, value: String(minuteOfDay) };
}
