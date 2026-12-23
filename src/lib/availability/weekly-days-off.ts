import { cairoDay } from "@/lib/time";
import { weekdaySet } from "@/lib/validation";
import { isProtectedState, type SlotLike } from "./slots";

/** Friday and Saturday (0 = Sunday), the default for a newly approved professional (FR-008). */
export const DEFAULT_WEEKDAYS_OFF: readonly number[] = [5, 6];

export type WeekdaysCheck = { ok: true; weekdays: number[] } | { ok: false; code: "weekday.invalid" };

/** Every weekday 0 to 6, each at most once. The test itself is `weekdaySet`; the result is sorted, as stored. */
export function checkWeekdays(weekdays: readonly number[]): WeekdaysCheck {
  const result = weekdaySet(weekdays);
  if (!result.ok) return { ok: false, code: "weekday.invalid" };
  return { ok: true, weekdays: result.value === "" ? [] : result.value.split(",").map(Number) };
}

/** The weekdays in `next` that `current` did not already have. Only these can break a booking (FR-009). */
export function newlyAddedWeekdays(current: readonly number[], next: readonly number[]): number[] {
  const had = new Set(current);
  return [...new Set(next)].filter((w) => !had.has(w)).sort((a, b) => a - b);
}

/** True when the slot starts on one of the weekdays, by its Africa/Cairo calendar date. */
export function startsOnWeekday(slot: Pick<SlotLike, "startsAt">, weekdays: readonly number[]): boolean {
  return weekdays.includes(cairoDay(slot.startsAt).weekday);
}

/**
 * The Cairo dates ("YYYY-MM-DD", in order, each once) of future `held` or `confirmed` slots that fall on a weekday
 * being added to the weekly day off (FR-009). When this is not empty the whole change is refused and no slot is touched
 * (FR-013); the caller names these dates. A slot is "future" when it has not started yet.
 */
export function findProtectedOccurrences(added: readonly number[], slots: readonly SlotLike[], now: Date): string[] {
  const dates = slots
    .filter((slot) => isProtectedState(slot.state) && slot.startsAt.getTime() >= now.getTime() && startsOnWeekday(slot, added))
    .map((slot) => cairoDay(slot.startsAt).key);
  return [...new Set(dates)].sort();
}
