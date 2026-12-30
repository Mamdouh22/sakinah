import type { Role } from "@/lib/auth/roles";
import type { AppDb } from "@/lib/db/types";
import { cairoDay, type CairoDay } from "@/lib/time";
import { closureCoversSlot, closureFromRow, isSlotHidden } from "./closures";
import { deleteOpenSlot, findSlotById, insertSlot, moveSlotState, readClosuresOnDay, readWeek, readWeeklyDaysOff, type SlotRow } from "./repo";
import { checkNewSlot, isProtectedState, type SlotRefusal, type SlotState } from "./slots";
import { startsOnWeekday } from "./weekly-days-off";

/**
 * The cores behind the slot actions in `actions.ts` (contracts/server-actions.md). Each takes its database, clock and
 * the signed-in account as arguments, so tests can pass their own; `actions.ts` passes the real ones.
 *
 * Every core runs the same three checks before it writes, in this order:
 *   1. role/status: only a `professional` account (the page-level guard `requireProfessionalArea` has already sent
 *      applicant, rejected and signed-out visitors away; this is the second line, inside the action);
 *   2. ownership: the slot belongs to the signed-in account. A slot id of someone else, or one that does not exist,
 *      gets the same answer, so an id cannot be probed;
 *   3. confirmed-session protection: a `held` or `confirmed` slot is never deleted, blocked or unblocked (FR-007, FR-013).
 * No rule condition is written here. The window, step and duration come from `slots.ts`, which calls the shared
 * `validation/rules/` modules; the closure overlap test is `closureCoversSlot`; the weekday test is `startsOnWeekday`.
 */

export type ActionDeps = {
  db: AppDb;
  now: () => Date;
  /** The signed-in account, or null for a visitor. */
  account: { id: string; role: Role } | null;
};

/** The slot as the browser receives it: plain values only. */
export type SlotView = { id: string; startsAt: string; durationMinutes: number; state: SlotState };

const view = (row: SlotRow): SlotView => ({ id: row.id, startsAt: row.startsAt.toISOString(), durationMinutes: row.durationMinutes, state: row.state });

export const DENIED = { ok: false, code: "access.denied" } as const;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isProfessional = (account: ActionDeps["account"]): account is NonNullable<ActionDeps["account"]> => account !== null && account.role === "professional";

/** Where a closure-caused refusal sends the professional (FR-005). */
export const CLOSURES_PATH = "/pro/hours/closures";

/* addSlot ---------------------------------------------------------------------------------------------------------- */

export type AddSlotResult =
  | { ok: true; slot: SlotView }
  | { ok: false; code: "access.denied" | "slot.invalid" | SlotRefusal | "slot.overlap" }
  | { ok: false; code: "slot.closedDay"; kind: "weeklyDayOff" | "closure"; link: typeof CLOSURES_PATH };

const asInt = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) ? value : null);

/** "YYYY-MM-DD" that names a real calendar day, as a Cairo day; null otherwise. */
export function readDay(value: unknown): CairoDay | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const day = cairoDay(`${value}T12:00:00Z`);
  return day.key === value ? day : null;
}

/**
 * FR-001: the professional adds a slot by date, start time and duration. Order, as in the contract: past, window, step,
 * duration, midnight (all inside `checkNewSlot`), then weekly day off / closure (friendlier, app-level), then the
 * database `EXCLUDE` constraint, which alone decides overlap (research R-01).
 */
export async function addSlotCore(deps: ActionDeps, input: Record<string, unknown>): Promise<AddSlotResult> {
  const { db, now, account } = deps;
  if (!isProfessional(account)) return DENIED;

  const day = readDay(input.cairoDate);
  const hour = asInt(input.hour);
  const minute = asInt(input.minute);
  const durationMinutes = asInt(input.durationMinutes);
  if (!day || hour === null || minute === null || durationMinutes === null) return { ok: false, code: "slot.invalid" };

  const checked = checkNewSlot({ day, hour, minute, durationMinutes }, now());
  if (!checked.ok) return { ok: false, code: checked.code };

  if (startsOnWeekday({ startsAt: checked.startsAt }, await readWeeklyDaysOff(db, account.id))) {
    return { ok: false, code: "slot.closedDay", kind: "weeklyDayOff", link: CLOSURES_PATH };
  }
  for (const closure of await readClosuresOnDay(db, account.id, day)) {
    const input = closureFromRow(closure);
    if (input && closureCoversSlot(input, { startsAt: checked.startsAt, durationMinutes })) {
      return { ok: false, code: "slot.closedDay", kind: "closure", link: CLOSURES_PATH };
    }
  }

  // The caller's own id: ownership is by construction, there is no existing row to own yet. Never read from `input`.
  const written = await insertSlot(db, { professionalId: account.id, startsAt: checked.startsAt, durationMinutes });
  return written.ok ? { ok: true, slot: view(written.slot) } : { ok: false, code: written.code };
}

/* deleteSlot / blockSlot / unblockSlot ------------------------------------------------------------------------------ */

export type ChangeSlotResult =
  | { ok: true; slot: SlotView | null }
  | { ok: false; code: "access.denied" | "slot.notFound" | "slot.protected" | "slot.wrongState" };

type Change = { action: "delete" | "block" | "unblock"; need: "open" | "blocked" };

/** The shared body of the three: role, ownership, protection, state, then one write that repeats owner and state in its WHERE. */
async function changeSlot(deps: ActionDeps, input: Record<string, unknown>, change: Change): Promise<ChangeSlotResult> {
  const { db, now, account } = deps;
  if (!isProfessional(account)) return DENIED;

  const slotId = typeof input.slotId === "string" && UUID.test(input.slotId) ? input.slotId.toLowerCase() : null;
  const slot = slotId ? await findSlotById(db, slotId) : null;
  if (!slot || slot.professionalId !== account.id) return { ok: false, code: "slot.notFound" };

  if (isProtectedState(slot.state)) return { ok: false, code: "slot.protected" };
  if (slot.state !== change.need) return { ok: false, code: "slot.wrongState" };

  if (change.action === "delete") {
    if (await deleteOpenSlot(db, { slotId: slot.id, professionalId: account.id })) return { ok: true, slot: null };
    const current = await findSlotById(db, slot.id);
    return { ok: false, code: !current || current.professionalId !== account.id ? "slot.notFound" : isProtectedState(current.state) ? "slot.protected" : "slot.wrongState" };
  }
  const to = change.action === "block" ? "blocked" : "open";
  const moved = await moveSlotState(db, { slotId: slot.id, professionalId: account.id, from: change.need, to, now: now() });
  if (moved) return { ok: true, slot: view(moved) };
  const current = await findSlotById(db, slot.id);
  return { ok: false, code: !current || current.professionalId !== account.id ? "slot.notFound" : isProtectedState(current.state) ? "slot.protected" : "slot.wrongState" };
}

export const deleteSlotCore = (deps: ActionDeps, input: Record<string, unknown>) => changeSlot(deps, input, { action: "delete", need: "open" });
export const blockSlotCore = (deps: ActionDeps, input: Record<string, unknown>) => changeSlot(deps, input, { action: "block", need: "open" });
export const unblockSlotCore = (deps: ActionDeps, input: Record<string, unknown>) => changeSlot(deps, input, { action: "unblock", need: "blocked" });


/* loadWeek (read only) ----------------------------------------------------------------------------------------------- */

/** A closure as the week grid draws it. The private reason is never sent (FR-016). */
export type ClosureView = { id: string; cairoDate: string; wholeDay: boolean; startsAt: string | null; endsAt: string | null };

export type WeekView = { weekStart: string; slots: SlotView[]; closures: ClosureView[]; weekdaysOff: number[] };
export type LoadWeekResult = { ok: true; week: WeekView } | { ok: false; code: "access.denied" | "slot.invalid" };

/** The professional's own seven days from `weekStart` (a Cairo date), every slot state included, except an `open` time a day off or block hides. Reads only the signed-in account's rows. */
export async function loadWeekCore(deps: ActionDeps, input: Record<string, unknown>): Promise<LoadWeekResult> {
  const { db, account } = deps;
  if (!isProfessional(account)) return DENIED;
  const start = readDay(input.weekStart);
  if (!start) return { ok: false, code: "slot.invalid" };
  const { slots, closures, weekdaysOff } = await readWeek(db, account.id, start);
  // An open time inside a day off or block is hidden here too (FR-012). Worked out now, from the closures as they stand; no slot is written.
  const closureInputs = closures.flatMap((c) => closureFromRow(c) ?? []);
  const shown = slots.filter((slot) => !isSlotHidden(slot, weekdaysOff, closureInputs));
  return {
    ok: true,
    week: {
      weekStart: start.key,
      slots: shown.map(view),
      closures: closures.map((c) => ({ id: c.id, cairoDate: c.cairoDate, wholeDay: c.wholeDay, startsAt: c.startsAt?.toISOString() ?? null, endsAt: c.endsAt?.toISOString() ?? null })),
      weekdaysOff,
    },
  };
}
