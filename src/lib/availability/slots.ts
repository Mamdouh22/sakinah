import type { slotState } from "@/lib/db/schema";
import { cairoWallClockToUtc, type CairoDay } from "@/lib/time";
import { slotDuration, slotWindow, type ErrorCode } from "@/lib/validation";

/** The four slot states (data-model.md `availability_slots.state`, FR-019). */
export type SlotState = (typeof slotState.enumValues)[number];

/** Shared authority for in-memory protection checks and SQL candidate filtering. */
export const PROTECTED_SLOT_STATES = ["held", "confirmed"] as const satisfies readonly SlotState[];

/** The minimum a pure check needs to know about a stored slot. */
export type SlotLike = { startsAt: Date; durationMinutes: number; state: SlotState };

/** `held` and `confirmed` belong to a booking: this slice never deletes, blocks, hides or overwrites them (FR-007, FR-013). */
export function isProtectedState(state: SlotState): boolean {
  return (PROTECTED_SLOT_STATES as readonly string[]).includes(state);
}

/** When a slot ends. Slots are half-open: `[startsAt, endsAt)`, so two slots that exactly abut do not overlap (FR-017). */
export function slotEnd(slot: Pick<SlotLike, "startsAt" | "durationMinutes">): Date {
  return new Date(slot.startsAt.getTime() + slot.durationMinutes * 60_000);
}

/** True when two half-open time ranges share any time. */
export function rangesOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();
}

/** True when a slot starting at this Cairo wall-clock time and lasting this long would end after 24:00 of the same day (FR-005). Wall-clock arithmetic, so a 23- or 25-hour day does not matter. */
export function crossesMidnight(hour: number, minute: number, durationMinutes: number): boolean {
  return hour * 60 + minute + durationMinutes > 24 * 60;
}

/** The reasons a new slot is refused here. The first four come from the shared validation module (Constitution VI). */
export type SlotRefusal = Extract<ErrorCode, "slot.window" | "slot.step" | "slot.duration"> | "slot.past" | "slot.crossesMidnight";

export type SlotCheck = { ok: true; startsAt: Date; endsAt: Date } | { ok: false; code: SlotRefusal };

export type NewSlotInput = {
  /** The Africa/Cairo calendar day the professional picked. */
  day: CairoDay;
  /** Africa/Cairo wall-clock start time. */
  hour: number;
  minute: number;
  durationMinutes: number;
};

/**
 * Checks a requested slot, in the order contracts/server-actions.md names: past, window, step, duration, midnight.
 * The window, the 15-minute step and the duration range are NOT decided here: this function calls
 * `slotWindow` and `slotDuration` from `src/lib/validation` and passes their answer on (the same way
 * `onboarding/apply.ts` calls the `years` rule). Only the two checks that have no `validation/rules/` counterpart are
 * written here: not in the past (FR-004) and not crossing midnight (FR-005).
 * Overlap with another slot, and a weekly day off or closure, are decided by the caller and the database (FR-004).
 */
export function checkNewSlot(input: NewSlotInput, now: Date): SlotCheck {
  const { day, hour, minute, durationMinutes } = input;
  const startsAt = cairoWallClockToUtc(day, hour, minute);

  if (startsAt.getTime() < now.getTime()) return { ok: false, code: "slot.past" };

  const window = slotWindow(hour, minute);
  if (!window.ok) return { ok: false, code: window.code as SlotRefusal };

  const duration = slotDuration(durationMinutes);
  if (!duration.ok) return { ok: false, code: duration.code as SlotRefusal };

  // With today's limits (start at most 22:00, at most 120 minutes) this cannot fire; it stays so FR-005 holds if a limit ever changes.
  if (crossesMidnight(hour, minute, durationMinutes)) return { ok: false, code: "slot.crossesMidnight" };

  return { ok: true, startsAt, endsAt: new Date(startsAt.getTime() + durationMinutes * 60_000) };
}
