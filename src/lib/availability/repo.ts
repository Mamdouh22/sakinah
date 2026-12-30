import { and, asc, eq, gte, inArray, lt, lte, ne, sql } from "drizzle-orm";
import type { AppDb } from "@/lib/db/types";
import { availabilityClosures, availabilitySlots, weeklyDaysOff } from "@/lib/db/schema";
import { cairoDay, cairoWallClockToUtc, shiftDays, type CairoDay } from "@/lib/time";
import { closureCandidateLookbackStart, closureFromRow, closureWindow, findProtectedOverlaps, isSlotHidden, type ClosureInput } from "./closures";
import { PROTECTED_SLOT_STATES } from "./slots";
import { DEFAULT_WEEKDAYS_OFF, findProtectedOccurrences, newlyAddedWeekdays } from "./weekly-days-off";
import { withProfessionalWriteLock, type WriteProbe } from "./write-lock";
import { closureDate } from "@/lib/validation";

/**
 * Every query and write for the three availability tables (data-model.md). The rules are decided in the pure modules
 * next to this file (`slots.ts`, `closures.ts`, `weekly-days-off.ts`); this file reads rows, hands them to those modules
 * and writes only when the rule allows. The database `EXCLUDE` constraint is the authority on overlap (research R-01).
 * Nothing here ever changes or removes a `held` or `confirmed` slot (FR-013), and a closure never writes to a slot
 * (research R-02). Every function takes the database as an argument, so tests pass their own.
 */

export type SlotRow = typeof availabilitySlots.$inferSelect;
/** A closure as the week view needs it. The private reason is not selected (FR-016). */
export type ClosureSummary = Pick<typeof availabilityClosures.$inferSelect, "id" | "cairoDate" | "wholeDay" | "startsAt" | "endsAt">;
/** A closure as the owner's own closures page needs it, with the private reason (FR-016). */
export type OwnClosure = ClosureSummary & { reason: string | null };

const iso = (d: Date) => d.toISOString();

/** The SQLSTATE of a database error, however many layers the driver wrapped it in. */
function pgCode(error: unknown): string | undefined {
  let e = error as { code?: unknown; cause?: unknown } | undefined;
  for (let depth = 0; e && depth < 5; depth++, e = e.cause as typeof e) if (typeof e.code === "string") return e.code;
  return undefined;
}
const EXCLUSION_VIOLATION = "23P01";

/** Reads --------------------------------------------------------------------------------------------------------- */

/** The weekly days off, or the Friday/Saturday default when the professional has no row yet (FR-008). */
export async function readWeeklyDaysOff(db: AppDb, professionalId: string): Promise<number[]> {
  const [row] = await db.select({ weekdays: weeklyDaysOff.weekdays }).from(weeklyDaysOff).where(eq(weeklyDaysOff.professionalId, professionalId));
  return row ? row.weekdays : [...DEFAULT_WEEKDAYS_OFF];
}

/** Everything the week grid shows for the seven Cairo days starting at `weekStart`: slots in every state, the closures that touch the week, the weekly days off. */
export async function readWeek(db: AppDb, professionalId: string, weekStart: CairoDay) {
  const from = cairoWallClockToUtc(weekStart, 0, 0);
  const to = cairoWallClockToUtc(shiftDays(weekStart, 7), 0, 0);
  const slots = await db
    .select()
    .from(availabilitySlots)
    .where(and(eq(availabilitySlots.professionalId, professionalId), gte(availabilitySlots.startsAt, from), lt(availabilitySlots.startsAt, to)))
    .orderBy(asc(availabilitySlots.startsAt));
  const closures: ClosureSummary[] = await db
    .select({ id: availabilityClosures.id, cairoDate: availabilityClosures.cairoDate, wholeDay: availabilityClosures.wholeDay, startsAt: availabilityClosures.startsAt, endsAt: availabilityClosures.endsAt })
    .from(availabilityClosures)
    .where(and(eq(availabilityClosures.professionalId, professionalId), gte(availabilityClosures.cairoDate, weekStart.key), lte(availabilityClosures.cairoDate, shiftDays(weekStart, 6).key)))
    .orderBy(asc(availabilityClosures.cairoDate));
  return { slots, closures, weekdaysOff: await readWeeklyDaysOff(db, professionalId) };
}

/** The professional's slots, in any state, that share any time with `[startsAt, endsAt)`. Two slots that exactly abut do not (FR-017). Used to explain a refusal before a write; the constraint decides. */
export async function findOverlappingSlots(db: AppDb, professionalId: string, startsAt: Date, endsAt: Date): Promise<SlotRow[]> {
  return db
    .select()
    .from(availabilitySlots)
    .where(
      and(
        eq(availabilitySlots.professionalId, professionalId),
        sql`${availabilitySlots.startsAt} < ${iso(endsAt)}::timestamptz`,
        sql`${availabilitySlots.startsAt} + make_interval(mins => ${availabilitySlots.durationMinutes}::int) > ${iso(startsAt)}::timestamptz`,
      ),
    )
    .orderBy(asc(availabilitySlots.startsAt));
}

/** One slot by id, whatever its owner or state, or null. The caller decides ownership; this only reads. */
export async function findSlotById(db: AppDb, slotId: string): Promise<SlotRow | null> {
  const [row] = await db.select().from(availabilitySlots).where(eq(availabilitySlots.id, slotId));
  return row ?? null;
}

/** The professional's closures anchored to one Cairo day, without the private reason. Used to explain a refused slot before a write. */
export async function readClosuresOnDay(db: AppDb, professionalId: string, day: CairoDay): Promise<ClosureSummary[]> {
  return db
    .select({ id: availabilityClosures.id, cairoDate: availabilityClosures.cairoDate, wholeDay: availabilityClosures.wholeDay, startsAt: availabilityClosures.startsAt, endsAt: availabilityClosures.endsAt })
    .from(availabilityClosures)
    .where(and(eq(availabilityClosures.professionalId, professionalId), eq(availabilityClosures.cairoDate, day.key)));
}

/** The owner's own closures from `fromDay` on, soonest first, with the private reason (FR-016). Call this from the owner's pages only. */
export async function readUpcomingClosures(db: AppDb, professionalId: string, fromDay: CairoDay): Promise<OwnClosure[]> {
  return db
    .select({
      id: availabilityClosures.id,
      cairoDate: availabilityClosures.cairoDate,
      wholeDay: availabilityClosures.wholeDay,
      startsAt: availabilityClosures.startsAt,
      endsAt: availabilityClosures.endsAt,
      reason: availabilityClosures.reason,
    })
    .from(availabilityClosures)
    .where(and(eq(availabilityClosures.professionalId, professionalId), gte(availabilityClosures.cairoDate, fromDay.key)))
    .orderBy(asc(availabilityClosures.cairoDate), asc(availabilityClosures.startsAt));
}

/**
 * The professional's `open` slots starting in `[from, to)` that are visible to anything that lists available times (FR-012,
 * research R-02): those not inside a weekly day off or a one-off closure. Computed now, from the closures as they stand;
 * nothing is written to any slot, so removing the last closure that covered a slot shows it again unchanged (SC-006).
 * The private reason is never selected here, so this is safe to hand to any reader.
 */
export async function readVisibleOpenSlots(db: AppDb, professionalId: string, from: Date, to: Date): Promise<SlotRow[]> {
  const open = await db
    .select()
    .from(availabilitySlots)
    .where(and(eq(availabilitySlots.professionalId, professionalId), eq(availabilitySlots.state, "open"), gte(availabilitySlots.startsAt, from), lt(availabilitySlots.startsAt, to)))
    .orderBy(asc(availabilitySlots.startsAt));
  if (open.length === 0) return [];
  const rows = await db
    .select({ cairoDate: availabilityClosures.cairoDate, wholeDay: availabilityClosures.wholeDay, startsAt: availabilityClosures.startsAt, endsAt: availabilityClosures.endsAt })
    .from(availabilityClosures)
    .where(and(eq(availabilityClosures.professionalId, professionalId), gte(availabilityClosures.cairoDate, cairoDay(from).key), lte(availabilityClosures.cairoDate, cairoDay(to.getTime() - 1).key)));
  const closures = rows.flatMap((row) => closureFromRow(row) ?? []);
  const weekdaysOff = await readWeeklyDaysOff(db, professionalId);
  return open.filter((slot) => !isSlotHidden(slot, weekdaysOff, closures));
}

/** Writes: slots ------------------------------------------------------------------------------------------------- */

export type InsertSlotResult = { ok: true; slot: SlotRow } | { ok: false; code: "slot.overlap" };

/** Adds an `open` slot. An overlap with any of the professional's slots, in any state, is refused by the database constraint. */
export async function insertSlot(db: AppDb, input: { professionalId: string; startsAt: Date; durationMinutes: number }): Promise<InsertSlotResult> {
  try {
    const [slot] = await db.insert(availabilitySlots).values({ professionalId: input.professionalId, startsAt: input.startsAt, durationMinutes: input.durationMinutes, state: "open" }).returning();
    return { ok: true, slot };
  } catch (error) {
    if (pgCode(error) === EXCLUSION_VIOLATION) return { ok: false, code: "slot.overlap" };
    throw error;
  }
}

/** Changes a slot's state only if it belongs to the professional and is in `from` now. A `held` or `confirmed` slot can never match, because only `open` and `blocked` are ever passed. */
export async function moveSlotState(db: AppDb, input: { slotId: string; professionalId: string; from: "open" | "blocked"; to: "open" | "blocked"; now: Date }): Promise<SlotRow | null> {
  const [row] = await db
    .update(availabilitySlots)
    .set({ state: input.to, updatedAt: input.now })
    .where(and(eq(availabilitySlots.id, input.slotId), eq(availabilitySlots.professionalId, input.professionalId), eq(availabilitySlots.state, input.from)))
    .returning();
  return row ?? null;
}

/** Deletes a slot only if it belongs to the professional and is `open`. Returns whether a row was removed. */
export async function deleteOpenSlot(db: AppDb, input: { slotId: string; professionalId: string }): Promise<boolean> {
  const rows = await db
    .delete(availabilitySlots)
    .where(and(eq(availabilitySlots.id, input.slotId), eq(availabilitySlots.professionalId, input.professionalId), eq(availabilitySlots.state, "open")))
    .returning({ id: availabilitySlots.id });
  return rows.length > 0;
}

/** Writes: weekly days off --------------------------------------------------------------------------------------- */

export type SetWeeklyDaysOffResult = { ok: true; weekdays: number[] } | { ok: false; code: "weekday.bookedSlots"; dates: string[] };

/**
 * Saves the weekly days off. For every weekday being newly added, if a future `held` or `confirmed` slot falls on it the
 * whole call is refused and nothing is written, naming each date (FR-009, FR-013). The weekdays must already be checked
 * with `checkWeekdays`.
 */
export async function replaceWeeklyDaysOff(db: AppDb, input: { professionalId: string; weekdays: number[]; now: () => Date; probe?: WriteProbe }): Promise<SetWeeklyDaysOffResult> {
  return withProfessionalWriteLock(db, input.professionalId, async (tx) => {
    const protectionNow = input.now();
    const current = await readWeeklyDaysOff(tx as unknown as AppDb, input.professionalId);
    const added = newlyAddedWeekdays(current, input.weekdays);
    if (added.length > 0) {
      const booked = await tx
        .select({ startsAt: availabilitySlots.startsAt, durationMinutes: availabilitySlots.durationMinutes, state: availabilitySlots.state })
        .from(availabilitySlots)
        .where(and(eq(availabilitySlots.professionalId, input.professionalId), inArray(availabilitySlots.state, PROTECTED_SLOT_STATES), gte(availabilitySlots.startsAt, protectionNow)));
      const dates = findProtectedOccurrences(added, booked, protectionNow);
      if (dates.length > 0) return { ok: false as const, code: "weekday.bookedSlots" as const, dates };
    }
    await input.probe?.("afterRead", tx);
    await input.probe?.("beforeWrite", tx);
    await tx
      .insert(weeklyDaysOff)
      .values({ professionalId: input.professionalId, weekdays: input.weekdays, updatedAt: protectionNow })
      .onConflictDoUpdate({ target: weeklyDaysOff.professionalId, set: { weekdays: input.weekdays, updatedAt: protectionNow } });
    return { ok: true as const, weekdays: input.weekdays };
  }, input.probe);
}

/** Writes: closures ---------------------------------------------------------------------------------------------- */

export type InsertClosureResult = { ok: true; id: string } | { ok: false; code: "closure.past" } | { ok: false; code: "closure.bookedSlots"; slots: SlotRow[] };

/**
 * Adds a one-off day off or block. If it would cover a `held` or `confirmed` slot it is refused, nothing is written and
 * the covered slots are returned so the caller can name the count and link the bookings (FR-011, FR-013). It never
 * writes to `availability_slots` (research R-02). The shape must already be checked with `checkClosureShape`.
 */
export async function insertClosure(db: AppDb, input: { professionalId: string; closure: ClosureInput; reason: string | null; now: () => Date; probe?: WriteProbe }): Promise<InsertClosureResult> {
  const window = closureWindow(input.closure);
  return withProfessionalWriteLock(db, input.professionalId, async (tx) => {
    const protectionNow = input.now();
    const date = closureDate(input.closure.day.key, cairoDay(protectionNow).key);
    if (!date.ok) return { ok: false as const, code: "closure.past" as const };
    const candidates = await tx
      .select()
      .from(availabilitySlots)
      .where(
        and(
          eq(availabilitySlots.professionalId, input.professionalId),
          inArray(availabilitySlots.state, PROTECTED_SLOT_STATES),
          gte(availabilitySlots.startsAt, closureCandidateLookbackStart(window.from)),
          lt(availabilitySlots.startsAt, window.to),
        ),
      );
    const covered = findProtectedOverlaps(input.closure, candidates);
    if (covered.length > 0) return { ok: false as const, code: "closure.bookedSlots" as const, slots: covered };
    await input.probe?.("afterRead", tx);
    await input.probe?.("beforeWrite", tx);
    const { closure } = input;
    const [row] = await tx
      .insert(availabilityClosures)
      .values({
        professionalId: input.professionalId,
        cairoDate: closure.day.key,
        wholeDay: closure.wholeDay,
        startsAt: closure.wholeDay ? null : closure.startsAt,
        endsAt: closure.wholeDay ? null : closure.endsAt,
        reason: input.reason,
        createdAt: protectionNow,
      })
      .returning({ id: availabilityClosures.id });
    return { ok: true as const, id: row.id };
  }, input.probe);
}

/** Removes a closure the professional owns. Never refused for a protection reason: removing a closure only ever frees time (SC-006). Returns whether a row was removed. */
export async function deleteClosure(db: AppDb, input: { closureId: string; professionalId: string }): Promise<boolean> {
  const rows = await db
    .delete(availabilityClosures)
    .where(and(eq(availabilityClosures.id, input.closureId), eq(availabilityClosures.professionalId, input.professionalId)))
    .returning({ id: availabilityClosures.id });
  return rows.length > 0;
}

/** Reads: calendar heat (FR-018) ---------------------------------------------------------------------------------- */

export type MonthHeat = {
  /** Slots per Cairo date ("YYYY-MM-DD") in the range, `blocked` ones left out. A date with none is absent. */
  counts: Record<string, number>;
  /** Cairo dates in the range covered by a whole-day closure. */
  closedDates: string[];
  weekdaysOff: number[];
};

/**
 * What the calendar heat widget needs for the Cairo days `[from, to)`: three queries for the whole range, never one per
 * day (quickstart.md Open Technical Question 4). The slots are grouped in the database by their Cairo date, worked out by
 * the zone name (FR-014); `blocked` slots are not counted, because the professional has pulled them from sale. A weekly
 * day off or a whole-day closure marks the day as off; a part-day closure does not. The private reason is never selected (FR-016).
 */
export async function readMonthHeat(db: AppDb, professionalId: string, from: CairoDay, to: CairoDay): Promise<MonthHeat> {
  const fromAt = cairoWallClockToUtc(from, 0, 0);
  const toAt = cairoWallClockToUtc(to, 0, 0);
  // Written without a bound value inside, so the SELECT and the GROUP BY are the same expression to the database.
  const cairoDate = sql<string>`to_char(${availabilitySlots.startsAt} at time zone 'Africa/Cairo', 'YYYY-MM-DD')`;
  const grouped = await db
    .select({ cairoDate, count: sql<number>`count(*)::int` })
    .from(availabilitySlots)
    .where(and(eq(availabilitySlots.professionalId, professionalId), ne(availabilitySlots.state, "blocked"), gte(availabilitySlots.startsAt, fromAt), lt(availabilitySlots.startsAt, toAt)))
    .groupBy(cairoDate);
  const closed = await db
    .select({ cairoDate: availabilityClosures.cairoDate })
    .from(availabilityClosures)
    .where(and(eq(availabilityClosures.professionalId, professionalId), eq(availabilityClosures.wholeDay, true), gte(availabilityClosures.cairoDate, from.key), lt(availabilityClosures.cairoDate, to.key)));
  return {
    counts: Object.fromEntries(grouped.map((row) => [row.cairoDate, row.count])),
    closedDates: [...new Set(closed.map((row) => row.cairoDate))],
    weekdaysOff: await readWeeklyDaysOff(db, professionalId),
  };
}
