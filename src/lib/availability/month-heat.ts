import { shiftDays } from "@/lib/time";
import { monthGridDays, monthOf, heatLevel, type MonthView } from "./month-grid";
import { readMonthHeat } from "./repo";
import { DENIED, isProfessional, type ActionDeps } from "./slot-actions";

/** The read-only core behind the `loadMonth` action (FR-018). Nothing here writes. The month layout is in `month-grid.ts`. */
export type LoadMonthResult = { ok: true; month: MonthView } | { ok: false; code: "access.denied" | "slot.invalid" };

/** The signed-in professional's own month for the calendar widget. Reads only their rows; one set of queries for the whole month. */
export async function loadMonthCore(deps: ActionDeps, input: Record<string, unknown>): Promise<LoadMonthResult> {
  const { db, account } = deps;
  if (!isProfessional(account)) return DENIED;
  const month = typeof input.month === "string" ? input.month : "";
  const grid = monthGridDays(month);
  if (!grid) return { ok: false, code: "slot.invalid" };
  const heat = await readMonthHeat(db, account.id, grid[0], shiftDays(grid[grid.length - 1], 1));
  const closed = new Set(heat.closedDates);
  return {
    ok: true,
    month: {
      month,
      days: grid.map((d) => {
        const count = heat.counts[d.key] ?? 0;
        return { key: d.key, day: d.day, weekday: d.weekday, inMonth: monthOf(d) === month, count, level: heatLevel(count), off: heat.weekdaysOff.includes(d.weekday) || closed.has(d.key) };
      }),
    },
  };
}
