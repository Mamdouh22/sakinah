import type { Result } from "../codes";

/**
 * A day off or block is for today or a later Africa/Cairo day (FR-010), the same idea as a slot not starting in the past
 * (FR-004) but by calendar day: today itself is allowed, even for a part of the day that has already passed. Both arguments
 * are Cairo calendar days as "YYYY-MM-DD" (`CairoDay.key`), which sort the same as dates. Weekly days off have no date, so
 * this applies to one-off closures only.
 */
export function closureDate(dayKey: string, todayKey: string): Result {
  return dayKey < todayKey ? { ok: false, code: "closure.past" } : { ok: true, value: dayKey };
}
