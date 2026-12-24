import { cairoDay, shiftDays, type CairoDay } from "@/lib/time";

/**
 * Pure month layout and tint levels for the calendar heat widget (FR-018). No database and no server code, so the
 * browser can import it. The read behind it is in `month-heat.ts`.
 */

/** Tint level of a day: 0 no slots, 1 for 1 to 2, 2 for 3 to 4, 3 for 5 or more (design-system "Heat month rules"). */
export type HeatLevel = 0 | 1 | 2 | 3;
export const heatLevel = (count: number): HeatLevel => (count <= 0 ? 0 : count <= 2 ? 1 : count <= 4 ? 2 : 3);

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** "YYYY-MM" of a Cairo day. */
export const monthOf = (day: Pick<CairoDay, "year" | "month">): string => `${String(day.year).padStart(4, "0")}-${String(day.month).padStart(2, "0")}`;

/** The month before or after `month` ("YYYY-MM"), or null if `month` is not one. */
export function shiftMonth(month: string, n: number): string | null {
  const m = MONTH.exec(month);
  if (!m) return null;
  return monthOf(cairoDay(new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1 + n, 1, 12))));
}

/**
 * Every Cairo day shown for `month`: whole weeks from the Sunday on or before the 1st to the Saturday on or after the
 * last day (35 or 42 days), so the grid always has full rows. Null when `month` is not "YYYY-MM" in a sensible range.
 */
export function monthGridDays(month: string): CairoDay[] | null {
  const m = MONTH.exec(month);
  if (!m || Number(m[1]) < 2000 || Number(m[1]) > 2100) return null;
  const first = cairoDay(new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1, 12)));
  const last = shiftDays(cairoDay(new Date(Date.UTC(Number(m[1]), Number(m[2]), 1, 12))), -1);
  const start = shiftDays(first, -first.weekday);
  const end = shiftDays(last, 6 - last.weekday);
  const length = Math.round((Date.UTC(end.year, end.month - 1, end.day) - Date.UTC(start.year, start.month - 1, start.day)) / 86_400_000) + 1;
  return Array.from({ length }, (_, i) => shiftDays(start, i));
}

export type HeatDay = { key: string; day: number; weekday: number; inMonth: boolean; count: number; level: HeatLevel; off: boolean };
export type MonthView = { month: string; days: HeatDay[] };
