import type { Result } from "../codes";

/**
 * A set of weekdays, 0 (Sunday) to 6 (Saturday), each at most once (FR-008, data-model.md `weekly_days_off.weekdays`).
 * An empty set is allowed: it means no weekly day off. The value is the sorted list joined by commas, the form the
 * database stores.
 */
export function weekdaySet(weekdays: readonly number[]): Result {
  const seen = new Set<number>();
  for (const w of weekdays) {
    if (!Number.isInteger(w) || w < 0 || w > 6 || seen.has(w)) return { ok: false, code: "weekday.invalid" };
    seen.add(w);
  }
  return { ok: true, value: [...seen].sort((a, b) => a - b).join(",") };
}
