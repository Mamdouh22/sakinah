import { cairoDay, cairoWallClockToUtc, type CairoDay } from "@/lib/time";
import { closureDate, closureReason, type ErrorCode } from "@/lib/validation";
import { checkClosureShape, type ClosureInput } from "./closures";
import { deleteClosure, insertClosure, readUpcomingClosures, readWeeklyDaysOff, replaceWeeklyDaysOff, type OwnClosure } from "./repo";
import { DENIED, isProfessional, readDay, UUID, type ActionDeps } from "./slot-actions";
import { checkWeekdays } from "./weekly-days-off";

/**
 * The cores behind the weekly-day-off and closure actions in `actions.ts` (contracts/server-actions.md). Same shape as
 * `slot-actions.ts`: each takes its database, clock and the signed-in account as arguments.
 *
 * Every core runs the same three checks before it writes, in this order:
 *   1. role/status: only a `professional` account (the page guard `requireProfessionalArea` has already sent applicant,
 *      rejected and signed-out visitors away; this is the second line, inside the action);
 *   2. ownership: the weekly-day-off row and every new closure are keyed by the signed-in account's own id, never by
 *      anything in the input; a closure id of someone else, or one that does not exist, gets the same answer;
 *   3. confirmed-session protection: a change to the weekly days off or a new closure is refused, whole and unwritten,
 *      when it would cover a `held` or `confirmed` slot (FR-009, FR-011, FR-013). Removing a closure is never refused (SC-006).
 * No rule condition is written here: the weekday set is `checkWeekdays`, the closure shape is `checkClosureShape`, the
 * reason is `closureReason`, and the overlap and protected-date tests run inside the repository's transactions.
 */

/** Where a refusal that mentions booked sessions sends the professional (FR-011). */
export const BOOKINGS_PATH = "/pro/bookings";

/** A closure as the owner's own closures page draws it. It carries the private reason, so it is only ever returned to its owner (FR-016). */
export type OwnClosureView = { id: string; cairoDate: string; wholeDay: boolean; startsAt: string | null; endsAt: string | null; reason: string | null };

const ownView = (c: OwnClosure): OwnClosureView => ({
  id: c.id,
  cairoDate: c.cairoDate,
  wholeDay: c.wholeDay,
  startsAt: c.startsAt?.toISOString() ?? null,
  endsAt: c.endsAt?.toISOString() ?? null,
  reason: c.reason,
});

const asInt = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) ? value : null);

/* setWeeklyDaysOff ------------------------------------------------------------------------------------------------- */

export type SetWeeklyDaysOffActionResult =
  | { ok: true; weekdays: number[] }
  | { ok: false; code: "access.denied" | "weekday.invalid" }
  | { ok: false; code: "weekday.bookedSlots"; dates: string[] };

/**
 * FR-008: the professional sets the full weekly day-off set. For every weekday being newly added, a future `held` or
 * `confirmed` slot on it refuses the WHOLE call, naming each date, and writes nothing, not even the other weekdays in the
 * same request (FR-009, FR-013; quickstart Open Technical Question 3). Ownership: the row is the caller's own, by key.
 */
export async function setWeeklyDaysOffCore(deps: ActionDeps, input: Record<string, unknown>): Promise<SetWeeklyDaysOffActionResult> {
  const { db, now, account } = deps;
  if (!isProfessional(account)) return DENIED;

  const raw = input.weekdays;
  if (!Array.isArray(raw) || !raw.every((w) => typeof w === "number")) return { ok: false, code: "weekday.invalid" };
  const checked = checkWeekdays(raw as number[]);
  if (!checked.ok) return { ok: false, code: checked.code };

  const saved = await replaceWeeklyDaysOff(db, { professionalId: account.id, weekdays: checked.weekdays, now });
  return saved.ok ? { ok: true, weekdays: saved.weekdays } : { ok: false, code: saved.code, dates: saved.dates };
}

/* addClosure ------------------------------------------------------------------------------------------------------- */

export type AddClosureActionResult =
  | { ok: true; closure: OwnClosureView }
  | { ok: false; code: "access.denied" | "closure.invalid" | Extract<ErrorCode, "closure.range" | "closure.reason" | "closure.past"> }
  | { ok: false; code: "closure.bookedSlots"; count: number; link: typeof BOOKINGS_PATH };

/** The closure's wall-clock range from the input, on the Cairo `day`, or null when a part-day input is missing or not whole numbers. */
function readRange(day: CairoDay, input: Record<string, unknown>): Extract<ClosureInput, { wholeDay: false }> | null {
  const [startHour, startMinute, endHour, endMinute] = [input.startHour, input.startMinute, input.endHour, input.endMinute].map(asInt);
  if (startHour === null || startMinute === null || endHour === null || endMinute === null) return null;
  // An end of 24:00 is the end of the day: it is the next day's midnight, which the shape rule accepts as this day's end.
  return { wholeDay: false, day, startsAt: cairoWallClockToUtc(day, startHour, startMinute), endsAt: cairoWallClockToUtc(day, endHour, endMinute) };
}

/**
 * FR-010: a one-off day off or block, a whole date or a start to end range on one date, with an optional private reason.
 * Order: input, not in the past (`closure.past`), shape (`closure.range`), reason, then the repository's transaction, which refuses the whole closure if it
 * would cover a `held` or `confirmed` slot and returns the count (FR-011, FR-013). It never writes to `availability_slots` (R-02).
 */
export async function addClosureCore(deps: ActionDeps, input: Record<string, unknown>): Promise<AddClosureActionResult> {
  const { db, now, account } = deps;
  if (!isProfessional(account)) return DENIED;

  const day = readDay(input.cairoDate);
  if (!day || typeof input.wholeDay !== "boolean") return { ok: false, code: "closure.invalid" };
  const date = closureDate(day.key, cairoDay(now()).key);
  if (!date.ok) return { ok: false, code: date.code as "closure.past" };
  const closure: ClosureInput | null = input.wholeDay ? { wholeDay: true, day } : readRange(day, input);
  if (!closure) return { ok: false, code: "closure.invalid" };

  const shape = checkClosureShape(closure);
  if (!shape.ok) return { ok: false, code: shape.code };

  if (input.reason !== undefined && input.reason !== null && typeof input.reason !== "string") return { ok: false, code: "closure.invalid" };
  const reason = closureReason(input.reason ?? "");
  if (!reason.ok) return { ok: false, code: reason.code as "closure.reason" };

  // The caller's own id: ownership is by construction, there is no existing row to own yet. Never read from `input`.
  const written = await insertClosure(db, { professionalId: account.id, closure, reason: reason.value === "" ? null : reason.value, now });
  if (!written.ok) {
    if (written.code === "closure.past") return { ok: false, code: "closure.past" };
    return { ok: false, code: written.code, count: written.slots.length, link: BOOKINGS_PATH };
  }
  return {
    ok: true,
    closure: {
      id: written.id,
      cairoDate: day.key,
      wholeDay: closure.wholeDay,
      startsAt: closure.wholeDay ? null : closure.startsAt.toISOString(),
      endsAt: closure.wholeDay ? null : closure.endsAt.toISOString(),
      reason: reason.value === "" ? null : reason.value,
    },
  };
}

/* removeClosure ---------------------------------------------------------------------------------------------------- */

export type RemoveClosureActionResult = { ok: true } | { ok: false; code: "access.denied" | "closure.notFound" };

/**
 * Removes a closure the professional owns. Never refused for a protection reason: removing a closure only frees time, and
 * the times it hid reappear because nothing about them was ever changed (SC-006, research R-02). Someone else's id and an
 * id that does not exist get the same answer, so an id cannot be probed.
 */
export async function removeClosureCore(deps: ActionDeps, input: Record<string, unknown>): Promise<RemoveClosureActionResult> {
  const { db, account } = deps;
  if (!isProfessional(account)) return DENIED;
  const closureId = typeof input.closureId === "string" && UUID.test(input.closureId) ? input.closureId.toLowerCase() : null;
  if (!closureId) return { ok: false, code: "closure.notFound" };
  return (await deleteClosure(db, { closureId, professionalId: account.id })) ? { ok: true } : { ok: false, code: "closure.notFound" };
}

/* loadClosures (read only) ----------------------------------------------------------------------------------------- */

export type ClosuresPageView = { weekdays: number[]; closures: OwnClosureView[] };
export type LoadClosuresResult = { ok: true; page: ClosuresPageView } | { ok: false; code: "access.denied" };

/**
 * The signed-in professional's own weekly days off and upcoming closures, for /pro/hours/closures. This is the one read
 * that returns the private reason (FR-016): it reads only the caller's own rows, and nothing else in the app calls it.
 */
export async function loadClosuresCore(deps: ActionDeps): Promise<LoadClosuresResult> {
  const { db, now, account } = deps;
  if (!isProfessional(account)) return DENIED;
  const [weekdays, closures] = await Promise.all([readWeeklyDaysOff(db, account.id), readUpcomingClosures(db, account.id, cairoDay(now()))]);
  return { ok: true, page: { weekdays, closures: closures.map(ownView) } };
}
