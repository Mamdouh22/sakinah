import { cairoDay, cairoWallClockToUtc, shiftDays, type CairoDay } from "@/lib/time";
import { closureRange } from "@/lib/validation";
import { isProtectedState, rangesOverlap, slotEnd, type SlotLike } from "./slots";
import { startsOnWeekday } from "./weekly-days-off";
import { SLOT_DURATION_MAX } from "@/lib/validation/limits";

/** A one-off day off or block (data-model.md `availability_closures`). The reason is private and never read here (FR-016). */
export type ClosureInput =
  | { wholeDay: true; day: CairoDay }
  | { wholeDay: false; day: CairoDay; startsAt: Date; endsAt: Date };

export type ClosureShapeCheck = { ok: true } | { ok: false; code: "closure.range" };

/** The shape rule: a part-day closure ends after it starts, on its own Cairo day. The test itself is `closureRange`. */
export function checkClosureShape(input: ClosureInput): ClosureShapeCheck {
  if (input.wholeDay) return { ok: true };
  const range = closureRange(input.startsAt, input.endsAt);
  if (!range.ok) return { ok: false, code: "closure.range" };
  // The range must also sit on the day the closure is anchored to, not just on one day.
  return range.value === input.day.key ? { ok: true } : { ok: false, code: "closure.range" };
}

/** The time a closure covers, as a half-open range of UTC instants. A whole day runs from 00:00 to the next 00:00 in Cairo. */
export function closureWindow(input: ClosureInput): { from: Date; to: Date } {
  if (!input.wholeDay) return { from: input.startsAt, to: input.endsAt };
  return { from: cairoWallClockToUtc(input.day, 0, 0), to: cairoWallClockToUtc(shiftDays(input.day, 1), 0, 0) };
}

/** Earliest slot start that can still overlap a closure, using the shared maximum duration. */
export function closureCandidateLookbackStart(windowFrom: Date): Date {
  return new Date(windowFrom.getTime() - SLOT_DURATION_MAX * 60_000);
}

/** True when any part of the slot falls inside the closure. */
export function closureCoversSlot(input: ClosureInput, slot: Pick<SlotLike, "startsAt" | "durationMinutes">): boolean {
  const { from, to } = closureWindow(input);
  return rangesOverlap(from, to, slot.startsAt, slotEnd(slot));
}

/**
 * The `held` and `confirmed` slots a new closure would cover. Any one of them means the closure is refused (FR-011,
 * FR-013); the caller names the count and points to the bookings. Nothing is written to those slots.
 */
export function findProtectedOverlaps<S extends SlotLike>(input: ClosureInput, slots: readonly S[]): S[] {
  return slots.filter((slot) => isProtectedState(slot.state) && closureCoversSlot(input, slot));
}

/**
 * Whether an `open` slot is currently hidden by at least one closure. Computed when read, from the closures as they
 * stand now, and never written to the slot (research R-02, FR-012): removing a closure removes the reason to hide, so
 * a slot covered by two closures stays hidden until both are gone, and nothing has to be restored.
 */
export function isHiddenByClosures(slot: Pick<SlotLike, "startsAt" | "durationMinutes">, closures: readonly ClosureInput[]): boolean {
  return closures.some((closure) => closureCoversSlot(closure, slot));
}

/** A closure row as stored (`availability_closures`), without the private reason. */
export type ClosureRowLike = { cairoDate: string; wholeDay: boolean; startsAt: Date | null; endsAt: Date | null };

/** The closure rule input for a stored row, or null for a row whose shape is broken (the database CHECK prevents one). */
export function closureFromRow(row: ClosureRowLike): ClosureInput | null {
  const day = cairoDay(`${row.cairoDate}T12:00:00Z`);
  if (row.wholeDay) return { wholeDay: true, day };
  return row.startsAt && row.endsAt ? { wholeDay: false, day, startsAt: row.startsAt, endsAt: row.endsAt } : null;
}

/**
 * Whether a slot is hidden from anything that lists available times right now (FR-012, research R-02): it is `open`, and
 * either its Cairo weekday is a weekly day off or a one-off closure covers it. Only `open` slots are ever hidden; a
 * blocked, held or confirmed slot is not, whatever covers it. Read-time only, nothing here is written to the slot.
 */
export function isSlotHidden(slot: SlotLike, weekdaysOff: readonly number[], closures: readonly ClosureInput[]): boolean {
  return slot.state === "open" && (startsOnWeekday(slot, weekdaysOff) || isHiddenByClosures(slot, closures));
}
