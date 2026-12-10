/**
 * How a wait is written (contracts/rate-limits-and-sessions.md rule 6): the time left, rounded up to whole minutes,
 * shown as "1 hour" when it is exactly 60 minutes and as "N minutes" otherwise. Pure, so screens and tests share it.
 */
export type WaitLabel = { key: "waitHour" } | { key: "waitMinutes"; minutes: number };

export function waitLabel(retryInMinutes: number): WaitLabel {
  const minutes = Math.max(1, Math.ceil(retryInMinutes));
  return minutes === 60 ? { key: "waitHour" } : { key: "waitMinutes", minutes };
}

/** Whole minutes left until `until`, rounded up, never below 1. */
export function minutesLeft(until: Date, now: Date): number {
  return Math.max(1, Math.ceil((until.getTime() - now.getTime()) / 60_000));
}
