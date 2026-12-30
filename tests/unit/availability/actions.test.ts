import { readdirSync, readFileSync, statSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Role } from "@/lib/auth/roles";
import { availabilityClosures, availabilitySlots, profiles, weeklyDaysOff } from "@/lib/db/schema";
import { addClosureCore, loadClosuresCore, removeClosureCore, setWeeklyDaysOffCore } from "@/lib/availability/closure-actions";
import { readVisibleOpenSlots } from "@/lib/availability/repo";
import { addSlotCore, blockSlotCore, deleteSlotCore, loadWeekCore, unblockSlotCore, type ActionDeps } from "@/lib/availability/slot-actions";
import { CLOSURE_REASON_MAX } from "@/lib/validation/limits";
import { cairoDay, cairoWallClockToUtc } from "@/lib/time";
import { createBookingHarness, type BookingHarness } from "../booking/harness";
import { bookingDb, syntheticMobile } from "../booking/fixtures";
import type { AppDb } from "@/lib/db/types";

/**
 * tasks.md T027 and T029: the four slot actions (addSlot, deleteSlot, blockSlot, unblockSlot). The cores run against an
 * guarded real local PostgreSQL with the reviewed migrations, including the overlap EXCLUDE constraint, so the overlap refusals
 * here come from the database itself. `actions.ts` is a thin wrapper; a source test at the end checks it calls the guard first.
 */
let t: { db: AppDb };
let harness: BookingHarness;
beforeAll(async () => {
  harness = await createBookingHarness();
  t = { db: bookingDb(harness.sql) };
});
afterAll(async () => {
  if (harness) { await harness.close(); console.info("004 actions runSchemasCleaned=true"); }
});

const NOW = new Date("2026-12-20T10:00:00Z");
const DAY = cairoDay("2027-01-12T12:00:00Z"); // a Tuesday: not in the default Friday/Saturday weekly day off
const KEY = DAY.key;
const at = (h: number, m = 0, day = DAY) => cairoWallClockToUtc(day, h, m);

beforeEach(async () => {
  await harness.sql.unsafe("TRUNCATE availability_slots, availability_closures, weekly_days_off CASCADE");
});

let counter = 0;
async function account(role: Role = "professional") {
  const id = randomUUID();
  await harness.sql`insert into users (id, email, created_at, email_confirmed_at) values (${id}, ${`a${++counter}@example.test`}, ${NOW}, ${NOW})`;
  await t.db.insert(profiles).values({ id, fullName: "Mona Ali", email: `p${id}@example.test`, mobile: syntheticMobile(counter), role, preferredLanguage: "ar", termsAcceptedAt: NOW, createdAt: NOW, updatedAt: NOW });
  return { id, role };
}
const depsFor = (who: { id: string; role: Role } | null): ActionDeps => ({ db: t.db, now: () => NOW, account: who });

const add = (who: { id: string; role: Role } | null, over: Partial<Record<string, unknown>> = {}) =>
  addSlotCore(depsFor(who), { cairoDate: KEY, hour: 10, minute: 0, durationMinutes: 60, ...over });

async function seed(professionalId: string, h: number, m: number, durationMinutes: number, state: "open" | "held" | "confirmed" | "blocked" = "open", day = DAY) {
  const [row] = await t.db.insert(availabilitySlots).values({ professionalId, startsAt: at(h, m, day), durationMinutes, state }).returning();
  return row;
}
const reread = async (id: string) => (await t.db.select().from(availabilitySlots).where(eq(availabilitySlots.id, id)))[0];
const count = async () => (await t.db.select().from(availabilitySlots)).length;

const NOT_PROFESSIONAL: (Role | null)[] = ["applicant", "rejected", "client", "admin", null];
const who = (r: Role | null) => (r === null ? null : { id: "11111111-1111-4111-8111-111111111111", role: r });

/* Check 1 of 3: role / status ------------------------------------------------------------------------------------ */

describe("role/status check: every action refuses an account that is not a professional", () => {
  it.each(NOT_PROFESSIONAL)("addSlot refuses %s and writes nothing", async (role) => {
    expect(await add(who(role))).toEqual({ ok: false, code: "access.denied" });
    expect(await count()).toBe(0);
  });

  it.each(NOT_PROFESSIONAL)("deleteSlot, blockSlot and unblockSlot refuse %s and leave the slot as it was", async (role) => {
    const owner = await account();
    const open = await seed(owner.id, 9, 0, 30);
    const blocked = await seed(owner.id, 11, 0, 30, "blocked");
    // Even an account that "is" the owner id but has a non-professional role is refused.
    const as = role === null ? null : { id: owner.id, role };
    expect(await deleteSlotCore(depsFor(as), { slotId: open.id })).toEqual({ ok: false, code: "access.denied" });
    expect(await blockSlotCore(depsFor(as), { slotId: open.id })).toEqual({ ok: false, code: "access.denied" });
    expect(await unblockSlotCore(depsFor(as), { slotId: blocked.id })).toEqual({ ok: false, code: "access.denied" });
    expect((await reread(open.id)).state).toBe("open");
    expect((await reread(blocked.id)).state).toBe("blocked");
  });
});

/* addSlot: one refusal test per check, in the order of contracts/server-actions.md -------------------------------- */

describe("addSlot, checks in order (FR-002 to FR-005)", () => {
  it("1. refuses a start time in the past (FR-004)", async () => {
    const pro = await account();
    expect(await add(pro, { cairoDate: "2026-12-19" })).toEqual({ ok: false, code: "slot.past" });
    // Earlier today in Cairo is also the past: NOW is 12:00 in Cairo on 2026-12-20.
    expect(await add(pro, { cairoDate: "2026-12-20", hour: 11 })).toEqual({ ok: false, code: "slot.past" });
    expect(await count()).toBe(0);
  });

  it("2. refuses a start outside 06:00 to 22:00 (FR-002, window)", async () => {
    const pro = await account();
    expect(await add(pro, { hour: 5, minute: 45 })).toEqual({ ok: false, code: "slot.window" });
    expect(await add(pro, { hour: 22, minute: 15 })).toEqual({ ok: false, code: "slot.window" });
  });

  it("3. refuses a start that is not on a quarter hour (FR-002, step)", async () => {
    const pro = await account();
    expect(await add(pro, { hour: 10, minute: 10 })).toEqual({ ok: false, code: "slot.step" });
  });

  it("4. refuses a duration outside 30 to 120 minutes (FR-003)", async () => {
    const pro = await account();
    expect(await add(pro, { durationMinutes: 29 })).toEqual({ ok: false, code: "slot.duration" });
    expect(await add(pro, { durationMinutes: 121 })).toEqual({ ok: false, code: "slot.duration" });
  });

  it("5. midnight crossing (FR-005): the longest slot the other rules allow ends exactly at 24:00 and is accepted; the refusal itself is unit tested in slots.test.ts", async () => {
    // 22:00 + 120 minutes = 24:00 sharp. With today's limits nothing can pass the other checks and still cross midnight.
    const pro = await account();
    const result = await add(pro, { hour: 22, minute: 0, durationMinutes: 120 });
    expect(result.ok).toBe(true);
  });

  it("6a. refuses a day that is a weekly day off, saying so and linking to the closures page (FR-005, FR-008)", async () => {
    const pro = await account();
    const friday = cairoDay("2027-01-15T12:00:00Z"); // the default weekly day off is Friday and Saturday
    expect(await add(pro, { cairoDate: friday.key })).toEqual({ ok: false, code: "slot.closedDay", kind: "weeklyDayOff", link: "/pro/hours/closures" });
    // A professional who removed Friday from the set can add there.
    await t.db.insert(weeklyDaysOff).values({ professionalId: pro.id, weekdays: [6], updatedAt: NOW });
    expect((await add(pro, { cairoDate: friday.key })).ok).toBe(true);
  });

  it("6b. refuses a time inside a whole-day closure or a part-day closure, with the link; times outside a part-day closure are accepted (FR-005)", async () => {
    const pro = await account();
    const wholeDay = cairoDay("2027-01-13T12:00:00Z");
    const partDay = cairoDay("2027-01-14T12:00:00Z");
    await t.db.insert(availabilityClosures).values([
      { professionalId: pro.id, cairoDate: wholeDay.key, wholeDay: true },
      { professionalId: pro.id, cairoDate: partDay.key, wholeDay: false, startsAt: at(10, 0, partDay), endsAt: at(12, 0, partDay) },
    ]);
    const refusal = { ok: false, code: "slot.closedDay", kind: "closure", link: "/pro/hours/closures" };
    expect(await add(pro, { cairoDate: wholeDay.key })).toEqual(refusal);
    expect(await add(pro, { cairoDate: partDay.key, hour: 11, minute: 0 })).toEqual(refusal);
    expect(await add(pro, { cairoDate: partDay.key, hour: 9, minute: 30, durationMinutes: 60 })).toEqual(refusal); // reaches into 10:00
    expect((await add(pro, { cairoDate: partDay.key, hour: 9, minute: 0, durationMinutes: 60 })).ok).toBe(true); // ends exactly when the closure starts
    expect((await add(pro, { cairoDate: partDay.key, hour: 12, minute: 0 })).ok).toBe(true); // starts exactly when it ends
  });

  it.each(["open", "held", "confirmed", "blocked"] as const)("7. refuses an overlap with an existing %s slot: the database constraint decides (FR-004)", async (state) => {
    const pro = await account();
    await seed(pro.id, 10, 0, 60, state);
    expect(await add(pro, { hour: 10, minute: 30 })).toEqual({ ok: false, code: "slot.overlap" });
    expect(await add(pro, { hour: 9, minute: 30 })).toEqual({ ok: false, code: "slot.overlap" });
    expect(await count()).toBe(1);
  });

  it("refuses input that is not a date, a whole hour, a whole minute and a whole duration", async () => {
    const pro = await account();
    for (const bad of [{ cairoDate: "2027-02-30" }, { cairoDate: "tomorrow" }, { cairoDate: 20270112 }, { hour: "10" }, { minute: 7.5 }, { durationMinutes: null }]) {
      expect(await add(pro, bad)).toEqual({ ok: false, code: "slot.invalid" });
    }
  });

  it("success: writes an open slot for the signed-in professional and ignores a professionalId in the input", async () => {
    const pro = await account();
    const other = await account();
    const result = await add(pro, { professionalId: other.id });
    expect(result).toMatchObject({ ok: true, slot: { state: "open", durationMinutes: 60, startsAt: at(10).toISOString() } });
    const rows = await t.db.select().from(availabilitySlots);
    expect(rows).toHaveLength(1);
    expect(rows[0].professionalId).toBe(pro.id);
  });
});

describe("addSlot, FR-017: no minimum gap between slots", () => {
  it("accepts a slot that starts exactly when an existing slot ends (back to back, zero gap)", async () => {
    const pro = await account();
    await seed(pro.id, 10, 0, 60); // 10:00 to 11:00
    const result = await add(pro, { hour: 11, minute: 0, durationMinutes: 60 }); // 11:00 to 12:00
    expect(result.ok).toBe(true);
    expect(await count()).toBe(2);
  });

  it("accepts a slot that ends exactly when an existing slot starts, and fills a gap exactly (zero gap on both sides)", async () => {
    const pro = await account();
    await seed(pro.id, 10, 0, 60); // 10:00 to 11:00
    await seed(pro.id, 12, 0, 60); // 12:00 to 13:00
    expect((await add(pro, { hour: 9, minute: 0, durationMinutes: 60 })).ok).toBe(true); // 09:00 to 10:00 touches the first
    expect((await add(pro, { hour: 11, minute: 0, durationMinutes: 60 })).ok).toBe(true); // 11:00 to 12:00 touches both
    expect(await count()).toBe(4);
  });

  it("still refuses one minute of real overlap next to an abutting slot", async () => {
    const pro = await account();
    await seed(pro.id, 10, 0, 60);
    // 10:45 is on the quarter-hour step, so the only way to overlap by a little is a 15-minute shift.
    expect(await add(pro, { hour: 10, minute: 45, durationMinutes: 30 })).toEqual({ ok: false, code: "slot.overlap" });
  });
});

/* Checks 2 and 3 of 3: ownership, then confirmed-session protection, for the three slot changes -------------------- */

type Run = (deps: ActionDeps, input: Record<string, unknown>) => Promise<unknown>;
const THREE: { name: string; run: Run; startState: "open" | "blocked"; wrongState: "open" | "blocked"; success: { ok: true; state: string | null } }[] = [
  { name: "deleteSlot", run: deleteSlotCore, startState: "open", wrongState: "blocked", success: { ok: true, state: null } },
  { name: "blockSlot", run: blockSlotCore, startState: "open", wrongState: "blocked", success: { ok: true, state: "blocked" } },
  { name: "unblockSlot", run: unblockSlotCore, startState: "blocked", wrongState: "open", success: { ok: true, state: "open" } },
];

describe.each(THREE)("$name", ({ run, startState, wrongState, success }) => {
  it("ownership: refuses another professional's slot id and changes nothing", async () => {
    const owner = await account();
    const intruder = await account();
    const slot = await seed(owner.id, 10, 0, 60, startState);
    const result = await run(depsFor(intruder), { slotId: slot.id });
    expect(result).toEqual({ ok: false, code: "slot.notFound" });
    expect(await reread(slot.id)).toEqual(slot); // same state, same updatedAt: untouched
  });

  it("ownership: an id that does not exist, or is not an id, gets the same answer as someone else's", async () => {
    const pro = await account();
    expect(await run(depsFor(pro), { slotId: crypto.randomUUID() })).toEqual({ ok: false, code: "slot.notFound" });
    expect(await run(depsFor(pro), { slotId: "not-an-id" })).toEqual({ ok: false, code: "slot.notFound" });
    expect(await run(depsFor(pro), {})).toEqual({ ok: false, code: "slot.notFound" });
  });

  it.each(["held", "confirmed"] as const)("confirmed-session protection: refuses a %s slot, pointing to the booking, and never writes to it", async (state) => {
    const pro = await account();
    const slot = await seed(pro.id, 10, 0, 60, state);
    expect(await run(depsFor(pro), { slotId: slot.id })).toEqual({ ok: false, code: "slot.protected" });
    expect(await reread(slot.id)).toEqual(slot);
  });

  it(`state: refuses a slot that is ${wrongState}, not ${startState}`, async () => {
    const pro = await account();
    const slot = await seed(pro.id, 10, 0, 60, wrongState);
    expect(await run(depsFor(pro), { slotId: slot.id })).toEqual({ ok: false, code: "slot.wrongState" });
    expect(await reread(slot.id)).toEqual(slot);
  });

  it("success: the owner's own slot", async () => {
    const pro = await account();
    const slot = await seed(pro.id, 10, 0, 60, startState);
    const result = (await run(depsFor(pro), { slotId: slot.id })) as { ok: boolean; slot: { state: string } | null };
    expect(result.ok).toBe(true);
    expect(result.slot?.state ?? null).toBe(success.state);
    const after = await reread(slot.id);
    if (success.state === null) expect(after).toBeUndefined();
    else expect(after.state).toBe(success.state);
  });
});

describe("a blocked slot still occupies its time (FR-006)", () => {
  it("blocking keeps the row, so a new slot over it is still refused", async () => {
    const pro = await account();
    const slot = await seed(pro.id, 10, 0, 60);
    expect((await blockSlotCore(depsFor(pro), { slotId: slot.id })).ok).toBe(true);
    expect(await add(pro, { hour: 10, minute: 15 })).toEqual({ ok: false, code: "slot.overlap" });
  });
});

/* loadWeek (read only) -------------------------------------------------------------------------------------------- */

describe("loadWeek", () => {
  it.each(NOT_PROFESSIONAL)("refuses %s", async (role) => {
    expect(await loadWeekCore(depsFor(who(role)), { weekStart: "2027-01-10" })).toEqual({ ok: false, code: "access.denied" });
  });

  it("returns only the signed-in professional's own slots, in every state, and never the private closure reason", async () => {
    const pro = await account();
    const other = await account();
    await seed(pro.id, 10, 0, 60);
    await seed(pro.id, 12, 0, 60, "held");
    await seed(other.id, 14, 0, 60);
    // A part-day closure that covers neither slot: this test is about what is returned, not about hiding (Stage 3 tests that below).
    await t.db.insert(availabilityClosures).values({ professionalId: pro.id, cairoDate: KEY, wholeDay: false, startsAt: at(16), endsAt: at(17), reason: "private reason" });
    const result = await loadWeekCore(depsFor(pro), { weekStart: "2027-01-10" });
    if (!result.ok) throw new Error("expected ok");
    expect(result.week.slots.map((x) => x.state)).toEqual(["open", "held"]);
    expect(result.week.closures).toHaveLength(1);
    expect(JSON.stringify(result)).not.toContain("private reason");
  });

  it("refuses a weekStart that is not a date", async () => {
    const pro = await account();
    expect(await loadWeekCore(depsFor(pro), { weekStart: "next week" })).toEqual({ ok: false, code: "slot.invalid" });
  });
});

/* Stage 3: setWeeklyDaysOff, addClosure, removeClosure (tasks.md T039, T041) ------------------------------------------ */

const WEEKDAY_TUESDAY = 2;
const MONDAY = cairoDay("2027-01-11T12:00:00Z"); // the day before DAY
const weekdaysOf = async (id: string) => (await t.db.select().from(weeklyDaysOff).where(eq(weeklyDaysOff.professionalId, id)))[0]?.weekdays;
const closureRows = async () => t.db.select().from(availabilityClosures);
const setDays = (who: { id: string; role: Role } | null, weekdays: unknown) => setWeeklyDaysOffCore(depsFor(who), { weekdays });
const addClosureAs = (who: { id: string; role: Role } | null, over: Record<string, unknown> = {}) => addClosureCore(depsFor(who), { cairoDate: KEY, wholeDay: true, ...over });
const part = (sh: number, sm: number, eh: number, em: number) => ({ wholeDay: false, startHour: sh, startMinute: sm, endHour: eh, endMinute: em });

/* Check 1 of 3: role / status */
describe("role/status check for the closure actions: every one refuses an account that is not a professional", () => {
  it.each(NOT_PROFESSIONAL)("setWeeklyDaysOff refuses %s and writes nothing", async (role) => {
    expect(await setDays(who(role), [1])).toEqual({ ok: false, code: "access.denied" });
    expect(await t.db.select().from(weeklyDaysOff)).toHaveLength(0);
  });

  it.each(NOT_PROFESSIONAL)("addClosure refuses %s and writes nothing", async (role) => {
    expect(await addClosureAs(who(role))).toEqual({ ok: false, code: "access.denied" });
    expect(await closureRows()).toHaveLength(0);
  });

  it.each(NOT_PROFESSIONAL)("removeClosure refuses %s and leaves the closure as it was", async (role) => {
    const owner = await account();
    const made = await addClosureAs(owner);
    if (!made.ok) throw new Error("setup");
    const as = role === null ? null : { id: owner.id, role }; // even an account with the owner's id but another role is refused
    expect(await removeClosureCore(depsFor(as), { closureId: made.closure.id })).toEqual({ ok: false, code: "access.denied" });
    expect(await closureRows()).toHaveLength(1);
  });

  it("loadClosures refuses an account that is not a professional (the one read that carries the private reason)", async () => {
    for (const role of NOT_PROFESSIONAL) expect(await loadClosuresCore(depsFor(who(role)))).toEqual({ ok: false, code: "access.denied" });
  });
});

/* Check 2 of 3: ownership */
describe("ownership check for the closure actions", () => {
  it("removeClosure: another professional's closure id is refused and the closure stays", async () => {
    const [owner, other] = [await account(), await account()];
    const made = await addClosureAs(owner, { reason: "private" });
    if (!made.ok) throw new Error("setup");
    expect(await removeClosureCore(depsFor(other), { closureId: made.closure.id })).toEqual({ ok: false, code: "closure.notFound" });
    expect(await closureRows()).toHaveLength(1);
  });

  it("removeClosure: an id that does not exist, or is not an id, gets the same answer as someone else's", async () => {
    const [owner, other] = [await account(), await account()];
    const made = await addClosureAs(owner);
    if (!made.ok) throw new Error("setup");
    const theirs = await removeClosureCore(depsFor(other), { closureId: made.closure.id });
    for (const closureId of ["00000000-0000-4000-8000-000000000000", "not-an-id", 42, undefined]) {
      expect(await removeClosureCore(depsFor(other), { closureId })).toEqual(theirs);
    }
  });

  it("addClosure: the closure is written for the signed-in professional; a professionalId in the input is ignored", async () => {
    const [pro, other] = [await account(), await account()];
    const made = await addClosureAs(pro, { professionalId: other.id });
    expect(made.ok).toBe(true);
    const [row] = await closureRows();
    expect(row.professionalId).toBe(pro.id);
  });

  it("setWeeklyDaysOff: only the caller's own row is written; a professionalId in the input is ignored and another professional's row is untouched", async () => {
    const [pro, other] = [await account(), await account()];
    expect((await setDays(other, [0])).ok).toBe(true);
    expect((await setWeeklyDaysOffCore(depsFor(pro), { weekdays: [1, 2], professionalId: other.id })).ok).toBe(true);
    expect(await weekdaysOf(pro.id)).toEqual([1, 2]);
    expect(await weekdaysOf(other.id)).toEqual([0]);
  });

  it("loadClosures returns only the caller's own closures and weekly days off", async () => {
    const [pro, other] = [await account(), await account()];
    await addClosureAs(other, { reason: "someone else's note" });
    await setDays(other, [3]);
    const own = await loadClosuresCore(depsFor(pro));
    expect(own).toEqual({ ok: true, page: { weekdays: [5, 6], closures: [] } });
    expect(JSON.stringify(own)).not.toContain("someone else's note");
  });
});

/* Check 3 of 3: confirmed-session protection */
describe("setWeeklyDaysOff (FR-008, FR-009, FR-013)", () => {
  it("refuses the WHOLE call when a newly added weekday has a future held slot, names the date, and writes nothing (not even the other weekdays asked for)", async () => {
    const pro = await account();
    const held = await seed(pro.id, 10, 0, 60, "held"); // Tuesday 2027-01-12
    // Monday has no booking; Tuesday has. A partial apply would save Monday. The whole call must be refused instead.
    expect(await setDays(pro, [1, WEEKDAY_TUESDAY, 5, 6])).toEqual({ ok: false, code: "weekday.bookedSlots", dates: [KEY] });
    expect(await weekdaysOf(pro.id)).toBeUndefined(); // no row written: the default Friday/Saturday still stands
    expect(await loadClosuresCore(depsFor(pro))).toMatchObject({ ok: true, page: { weekdays: [5, 6] } });
    expect(await reread(held.id)).toEqual(held); // the booked slot is untouched
  });

  it("does the same when a row already exists: the stored set is left exactly as it was", async () => {
    const pro = await account();
    expect((await setDays(pro, [0, 6])).ok).toBe(true);
    await seed(pro.id, 10, 0, 60, "confirmed");
    expect(await setDays(pro, [0, 1, WEEKDAY_TUESDAY, 6])).toEqual({ ok: false, code: "weekday.bookedSlots", dates: [KEY] });
    expect(await weekdaysOf(pro.id)).toEqual([0, 6]);
  });

  it("names every conflicting date, soonest first, each once", async () => {
    const pro = await account();
    const later = cairoDay("2027-01-19T12:00:00Z"); // the next Tuesday
    await seed(pro.id, 9, 0, 30, "held", later);
    await seed(pro.id, 14, 0, 30, "confirmed");
    await seed(pro.id, 16, 0, 30, "held"); // same Tuesday again
    expect(await setDays(pro, [WEEKDAY_TUESDAY])).toEqual({ ok: false, code: "weekday.bookedSlots", dates: [KEY, later.key] });
  });

  it("is not stopped by a booked slot already in the past, by open or blocked slots, or by a booking on a weekday that is not being added", async () => {
    const pro = await account();
    await seed(pro.id, 10, 0, 60, "open");
    await seed(pro.id, 12, 0, 60, "blocked");
    await seed(pro.id, 10, 0, 60, "confirmed", cairoDay("2026-12-15T12:00:00Z")); // a past Tuesday
    await seed(pro.id, 10, 0, 60, "held", MONDAY); // Monday: not in the set below
    expect(await setDays(pro, [WEEKDAY_TUESDAY, 5, 6])).toEqual({ ok: true, weekdays: [WEEKDAY_TUESDAY, 5, 6] });
    expect(await weekdaysOf(pro.id)).toEqual([WEEKDAY_TUESDAY, 5, 6]);
  });

  it("lets a weekday that already has a booking stay in the set, and lets it be removed", async () => {
    const pro = await account();
    expect((await setDays(pro, [WEEKDAY_TUESDAY])).ok).toBe(true); // set before any booking
    await seed(pro.id, 10, 0, 60, "held");
    expect(await setDays(pro, [WEEKDAY_TUESDAY, 5])).toEqual({ ok: true, weekdays: [WEEKDAY_TUESDAY, 5] }); // only Friday is newly added, and it has no booking
    expect(await setDays(pro, [5])).toEqual({ ok: true, weekdays: [5] }); // removing the booked weekday is never refused
  });

  it("refuses a set that is not weekdays 0 to 6, each once, and writes nothing", async () => {
    const pro = await account();
    for (const bad of [[7], [-1], [1, 1], [1.5], ["1"], "1,2", null, undefined, { 0: 1 }]) {
      expect(await setDays(pro, bad), JSON.stringify(bad)).toEqual({ ok: false, code: "weekday.invalid" });
    }
    expect(await t.db.select().from(weeklyDaysOff)).toHaveLength(0);
  });

  it("success: saves the set sorted, with no weekly day off at all as a valid choice, and starts from the Friday/Saturday default", async () => {
    const pro = await account();
    expect(await loadClosuresCore(depsFor(pro))).toMatchObject({ page: { weekdays: [5, 6] } });
    expect(await setDays(pro, [6, 0, 3])).toEqual({ ok: true, weekdays: [0, 3, 6] });
    expect(await weekdaysOf(pro.id)).toEqual([0, 3, 6]);
    expect(await setDays(pro, [])).toEqual({ ok: true, weekdays: [] });
    expect(await weekdaysOf(pro.id)).toEqual([]);
  });
});

describe("addClosure (FR-010, FR-011, FR-013, research R-02)", () => {
  it("refuses a part-day range whose end is not after its start, or that crosses midnight (closure.range)", async () => {
    const pro = await account();
    for (const over of [part(11, 0, 10, 0), part(10, 0, 10, 0), part(20, 0, 25, 0), part(-1, 0, 5, 0)]) {
      expect(await addClosureAs(pro, over), JSON.stringify(over)).toEqual({ ok: false, code: "closure.range" });
    }
    expect(await closureRows()).toHaveLength(0);
  });

  it("refuses a closure on a day that has already passed (closure.past), whole day or part day, and writes nothing; today is accepted, even for hours already gone", async () => {
    const pro = await account(); // NOW is 2026-12-20 10:00 UTC, 12:00 in Cairo
    expect(await addClosureAs(pro, { cairoDate: "2026-12-19" })).toEqual({ ok: false, code: "closure.past" });
    expect(await addClosureAs(pro, { cairoDate: "2026-12-19", ...part(10, 0, 11, 0) })).toEqual({ ok: false, code: "closure.past" });
    expect(await closureRows()).toHaveLength(0);
    expect((await addClosureAs(pro, { cairoDate: "2026-12-20", ...part(8, 0, 9, 0) })).ok).toBe(true);
    expect((await addClosureAs(pro, { cairoDate: "2026-12-21" })).ok).toBe(true);
  });

  it("refuses a reason over the limit (closure.reason) and accepts one exactly at it", async () => {
    const pro = await account();
    expect(await addClosureAs(pro, { reason: "x".repeat(CLOSURE_REASON_MAX + 1) })).toEqual({ ok: false, code: "closure.reason" });
    expect(await closureRows()).toHaveLength(0);
    expect((await addClosureAs(pro, { reason: "x".repeat(CLOSURE_REASON_MAX) })).ok).toBe(true);
  });

  it("refuses input that is not a real day, a whole-day flag, whole-number times or a text reason", async () => {
    const pro = await account();
    for (const over of [{ cairoDate: "2027-02-30" }, { cairoDate: "tomorrow" }, { cairoDate: undefined }, { wholeDay: "yes" }, { wholeDay: undefined }, part(10, 0, 11, 0.5), { wholeDay: false }, { reason: 5 }]) {
      expect(await addClosureAs(pro, over), JSON.stringify(over)).toMatchObject({ ok: false, code: "closure.invalid" });
    }
    expect(await closureRows()).toHaveLength(0);
  });

  it("FR-011: refuses a whole day over a held slot, naming the count and linking to the bookings, and writes nothing", async () => {
    const pro = await account();
    const held = await seed(pro.id, 10, 0, 60, "held");
    const open = await seed(pro.id, 14, 0, 60, "open");
    expect(await addClosureAs(pro)).toEqual({ ok: false, code: "closure.bookedSlots", count: 1, link: "/pro/bookings" });
    expect(await closureRows()).toHaveLength(0);
    expect(await reread(held.id)).toEqual(held);
    expect(await reread(open.id)).toEqual(open);
  });

  it("FR-011: counts every held and confirmed slot a part-day range covers, and not the ones outside it", async () => {
    const pro = await account();
    await seed(pro.id, 9, 0, 60, "held");
    await seed(pro.id, 10, 0, 60, "confirmed");
    await seed(pro.id, 12, 0, 60, "confirmed"); // outside 09:30 to 10:30
    expect(await addClosureAs(pro, part(9, 30, 10, 30))).toEqual({ ok: false, code: "closure.bookedSlots", count: 2, link: "/pro/bookings" });
    expect(await closureRows()).toHaveLength(0);
  });

  it("FR-011: a booked slot of another professional does not stop this closure", async () => {
    const [pro, other] = [await account(), await account()];
    await seed(other.id, 10, 0, 60, "confirmed");
    expect((await addClosureAs(pro)).ok).toBe(true);
  });

  it("accepts a range that exactly abuts a booked slot on either side, and one that ends at the end of the day (24:00)", async () => {
    const pro = await account();
    await seed(pro.id, 10, 0, 60, "held");
    expect((await addClosureAs(pro, part(9, 0, 10, 0))).ok).toBe(true); // ends when the booking starts
    expect((await addClosureAs(pro, part(11, 0, 12, 0))).ok).toBe(true); // starts when it ends
    expect((await addClosureAs(pro, part(22, 0, 24, 0))).ok).toBe(true);
  });

  it("success: a whole day over only open and blocked slots never writes to availability_slots, and returns the closure with its reason to its owner", async () => {
    const pro = await account();
    await seed(pro.id, 9, 0, 60, "open");
    await seed(pro.id, 11, 0, 60, "blocked");
    const before = await t.db.select().from(availabilitySlots);
    const made = await addClosureAs(pro, { reason: "  Family trip  " });
    expect(made).toMatchObject({ ok: true, closure: { cairoDate: KEY, wholeDay: true, startsAt: null, endsAt: null, reason: "Family trip" } });
    expect(await t.db.select().from(availabilitySlots)).toEqual(before); // R-02: not a single column of a single slot changed
    expect(await closureRows()).toHaveLength(1);
  });

  it("success: a part-day range is stored as Cairo wall-clock instants; an empty reason is stored as no reason", async () => {
    const pro = await account();
    const made = await addClosureAs(pro, { ...part(13, 0, 15, 30), reason: "   " });
    if (!made.ok) throw new Error("setup");
    expect(made.closure).toMatchObject({ wholeDay: false, startsAt: at(13).toISOString(), endsAt: at(15, 30).toISOString(), reason: null });
    const [row] = await closureRows();
    expect(row.reason).toBeNull();
  });
});

describe("removeClosure (SC-006)", () => {
  it("removes the owner's own closure, and the open slot it hid is exactly as it was", async () => {
    const pro = await account();
    const slot = await seed(pro.id, 9, 0, 60, "open");
    const made = await addClosureAs(pro);
    if (!made.ok) throw new Error("setup");
    expect(await removeClosureCore(depsFor(pro), { closureId: made.closure.id })).toEqual({ ok: true });
    expect(await closureRows()).toHaveLength(0);
    expect(await reread(slot.id)).toEqual(slot);
  });

  it("is never refused for a protection reason: it succeeds even with a held and a confirmed slot on that date", async () => {
    const pro = await account();
    const made = await addClosureAs(pro);
    if (!made.ok) throw new Error("setup");
    // A booking can land on a closed date by another path (a held slot written directly); removing the closure must still work.
    await seed(pro.id, 10, 0, 60, "held");
    await seed(pro.id, 12, 0, 60, "confirmed");
    expect(await removeClosureCore(depsFor(pro), { closureId: made.closure.id })).toEqual({ ok: true });
    expect(await closureRows()).toHaveLength(0);
  });

  it("removing one of two closures on the same date leaves the other, and the slot stays hidden until both are gone", async () => {
    const pro = await account();
    await seed(pro.id, 9, 0, 60, "open");
    const [a, b] = [await addClosureAs(pro), await addClosureAs(pro, part(8, 0, 10, 0))];
    if (!a.ok || !b.ok) throw new Error("setup");
    const shown = async () => ((await loadWeekCore(depsFor(pro), { weekStart: weekStartKey })) as { ok: true; week: { slots: unknown[] } }).week.slots.length;
    expect(await shown()).toBe(0);
    await removeClosureCore(depsFor(pro), { closureId: a.closure.id });
    expect(await shown()).toBe(0);
    await removeClosureCore(depsFor(pro), { closureId: b.closure.id });
    expect(await shown()).toBe(1);
  });
});

const weekStartKey = cairoDay(new Date(Date.UTC(DAY.year, DAY.month - 1, DAY.day - DAY.weekday, 12))).key; // the Sunday that starts DAY's week

describe("loadWeek hides an open slot that a day off or block covers (FR-012), by reading, never by writing", () => {
  it("hides open slots on a weekly day off and inside a closure; a blocked slot stays on the grid", async () => {
    const pro = await account();
    await seed(pro.id, 9, 0, 60, "open");
    await seed(pro.id, 11, 0, 60, "blocked");
    const slots = async () => ((await loadWeekCore(depsFor(pro), { weekStart: weekStartKey })) as { ok: true; week: { slots: { state: string }[] } }).week.slots.map((s) => s.state);
    expect(await slots()).toEqual(["open", "blocked"]);
    await setDays(pro, [WEEKDAY_TUESDAY]);
    expect(await slots()).toEqual(["blocked"]);
    await setDays(pro, [5, 6]);
    expect(await slots()).toEqual(["open", "blocked"]);
    const closure = await addClosureAs(pro);
    expect(await slots()).toEqual(["blocked"]);
    if (closure.ok) await removeClosureCore(depsFor(pro), { closureId: closure.closure.id });
    expect(await slots()).toEqual(["open", "blocked"]);
  });
});

/* FR-016: the private reason is never client-visible */
describe("the private closure reason (FR-016, Constitution V)", () => {
  const SECRET = "PRIVATE-REASON-MARKER";
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? walk(join(dir, name)) : /\.(ts|tsx)$/.test(name) ? [join(dir, name)] : []));
  const root = fileURLToPath(new URL("../../../src", import.meta.url));
  const files = walk(root).map((path) => ({ path: relative(root, path).split(sep).join("/"), text: readFileSync(path, "utf8") }));

  it("never leaves the database through any read except the owner's own closures page: the week read, the visibility read and every action result other than addClosure's own answer omit it", async () => {
    const pro = await account();
    await seed(pro.id, 9, 0, 60, "open");
    await addClosureAs(pro, { reason: SECRET });
    const week = await loadWeekCore(depsFor(pro), { weekStart: weekStartKey });
    expect(JSON.stringify(week)).not.toContain(SECRET);
    const visible = await readVisibleOpenSlots(t.db, pro.id, at(0), at(24));
    expect(JSON.stringify(visible)).not.toContain(SECRET);
    // The owner's own page does show it to the owner:
    expect(JSON.stringify(await loadClosuresCore(depsFor(pro)))).toContain(SECRET);
  });

  it("is never in the answer to removeClosure, setWeeklyDaysOff, or any refusal", async () => {
    const pro = await account();
    const made = await addClosureAs(pro, { reason: SECRET });
    if (!made.ok) throw new Error("setup");
    await seed(pro.id, 14, 0, 60, "held");
    const answers = [await removeClosureCore(depsFor(pro), { closureId: made.closure.id }), await setDays(pro, [1]), await addClosureAs(pro, { reason: SECRET }), await addClosureAs(pro, { ...part(12, 0, 11, 0), reason: SECRET })];
    expect(JSON.stringify(answers)).not.toContain(SECRET);
  });

  it("is selected by exactly one query in the whole of src (readUpcomingClosures), called only by loadClosuresCore, which only the owner's closures page and its tests call", () => {
    const readers = files.filter((f) => /availabilityClosures\.reason/.test(f.text)).map((f) => f.path);
    expect(readers).toEqual(["lib/availability/repo.ts"]);
    const repo = files.find((f) => f.path === "lib/availability/repo.ts")!.text;
    expect(repo.match(/availabilityClosures\.reason/g)).toHaveLength(1);
    expect(repo.indexOf("availabilityClosures.reason")).toBeGreaterThan(repo.indexOf("export async function readUpcomingClosures"));
    // No select of the whole closures table anywhere (that would carry the reason with it):
    for (const f of files) expect(f.text, f.path).not.toMatch(/\.select\(\s*\)\s*\.from\(availabilityClosures\)/);
    const callers = files.filter((f) => /\b(?:readUpcomingClosures|loadClosuresCore)\b/.test(f.text)).map((f) => f.path).sort();
    expect(callers).toEqual(["app/[locale]/(professional)/pro/hours/closures/page.tsx", "lib/availability/closure-actions.ts", "lib/availability/repo.ts"]);
  });

  it("the pages that show a closure's reason sit under the signed-in professional area, and nothing client-facing imports the closure types that carry it", () => {
    const withReason = files.filter((f) => /OwnClosureView|OwnClosure\b/.test(f.text)).map((f) => f.path).sort();
    // Only the owner's own screens and the actions that serve them.
    expect(withReason).toEqual(["components/availability/AddClosureForm.tsx", "components/availability/ClosuresBoard.tsx", "components/availability/ClosuresList.tsx", "components/availability/closures-model.ts", "lib/availability/closure-actions.ts", "lib/availability/repo.ts"]);
  });
});

/* The wrapper ----------------------------------------------------------------------------------------------------- */

describe("actions.ts", () => {
  const source = readFileSync(new URL("../../../src/lib/availability/actions.ts", import.meta.url), "utf8");

  it("is a server-action file whose every action gets its account from requireProfessionalArea, never from the input", () => {
    expect(source.startsWith('"use server"')).toBe(true);
    expect(source).toMatch(/const account = await requireProfessionalArea\(path\)/);
    const actions = [...source.matchAll(/export async function (\w+)\(input/g)].map((m) => m[1]);
    expect(actions).toEqual(["addSlot", "deleteSlot", "blockSlot", "unblockSlot", "setWeeklyDaysOff", "addClosure", "removeClosure", "loadWeek", "loadMonth"]);
    const closureActions = ["setWeeklyDaysOff", "addClosure", "removeClosure"];
    for (const name of actions) {
      const path = closureActions.includes(name) ? "/pro/hours/closures" : "/pro/hours";
      expect(source).toMatch(new RegExp(`export async function ${name}\\(input[^)]*\\)[^{]*\\{\\s*return \\w+Core\\(await deps\\("${path}"\\), input \\?\\? \\{\\}\\)`));
    }
  });

  it("the closure cores call the shared rules and the repository's transactions, and write no condition of their own", () => {
    const text = readFileSync(new URL("../../../src/lib/availability/closure-actions.ts", import.meta.url), "utf8");
    for (const call of ["checkWeekdays(", "checkClosureShape(", "closureReason(", "replaceWeeklyDaysOff(", "insertClosure(", "deleteClosure("]) expect(text, call).toContain(call);
  });

  it("does not repeat any rule condition: no window, step, duration or overlap numbers in the action layer", () => {
    for (const file of ["actions.ts", "slot-actions.ts", "closure-actions.ts"]) {
      const text = readFileSync(new URL(`../../../src/lib/availability/${file}`, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
      expect(text, file).not.toMatch(/\b(?:30|120|15|22|1440)\b/);
    }
  });
});
