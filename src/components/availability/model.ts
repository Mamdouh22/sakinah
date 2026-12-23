import type { ClosureView, SlotView, WeekView } from "@/lib/availability/slot-actions";
import { cairoDay, cairoMinutesOfDay, type CairoDay } from "@/lib/time";

/**
 * Pure helpers for drawing the week (no rule lives here). The grid shows every half hour as one 44px row, so even a
 * 30-minute slot is a full-size touch target (Constitution VIII). The visible range is only what is drawn: which start
 * times are allowed is decided by the server, through the shared rules.
 */
export const GRID_FIRST_HOUR = 6;
export const GRID_LAST_HOUR = 24;
export const HALF_HOURS = (GRID_LAST_HOUR - GRID_FIRST_HOUR) * 2;

export type Selection = { kind: "slot"; id: string } | { kind: "new"; dayKey: string; time: string } | null;

export const slotDayKey = (slot: SlotView): string => cairoDay(slot.startsAt).key;

export const slotsOnDay = (week: WeekView, dayKey: string): SlotView[] =>
  week.slots.filter((s) => slotDayKey(s) === dayKey).sort((a, b) => a.startsAt.localeCompare(b.startsAt));

/** Where a slot sits in the grid, in half-hour rows from the top. */
export function slotRows(slot: SlotView): { top: number; rows: number } {
  const start = cairoMinutesOfDay(slot.startsAt);
  return { top: (start - GRID_FIRST_HOUR * 60) / 30, rows: slot.durationMinutes / 30 };
}

export const endsAt = (slot: SlotView): Date => new Date(new Date(slot.startsAt).getTime() + slot.durationMinutes * 60_000);

/** "HH:MM" for the time input, in Cairo wall-clock time, from a minute of the day. */
export function timeValue(minuteOfDay: number): string {
  const h = Math.floor(minuteOfDay / 60);
  const m = minuteOfDay % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export const closuresOnDay = (week: WeekView, dayKey: string): ClosureView[] => week.closures.filter((c) => c.cairoDate === dayKey);

/** A weekly day off, or a whole-day closure: the whole column is off. */
export const isDayOff = (week: WeekView, day: CairoDay): boolean => week.weekdaysOff.includes(day.weekday) || closuresOnDay(week, day.key).some((c) => c.wholeDay);

export const weekStartOf = (todayKey: string): CairoDay => {
  const today = cairoDay(`${todayKey}T12:00:00Z`);
  return cairoDay(new Date(Date.UTC(today.year, today.month - 1, today.day - today.weekday, 12)));
};

export function addSorted(week: WeekView, slot: SlotView): WeekView {
  return { ...week, slots: [...week.slots.filter((s) => s.id !== slot.id), slot].sort((a, b) => a.startsAt.localeCompare(b.startsAt)) };
}
export const removeSlot = (week: WeekView, id: string): WeekView => ({ ...week, slots: week.slots.filter((s) => s.id !== id) });
