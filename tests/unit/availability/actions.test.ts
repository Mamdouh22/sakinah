import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Role } from "@/lib/auth/roles";
import { availabilityClosures, availabilitySlots, profiles, weeklyDaysOff } from "@/lib/db/schema";
import { addSlotCore, blockSlotCore, deleteSlotCore, loadWeekCore, unblockSlotCore, type ActionDeps } from "@/lib/availability/slot-actions";
import { cairoDay, cairoWallClockToUtc } from "@/lib/time";
import { createTestDb, type TestDb } from "../db/harness";

/**
 * tasks.md T027 and T029: the four slot actions (addSlot, deleteSlot, blockSlot, unblockSlot). The cores run against an
 * in-process Postgres that has the real migrations, including the overlap EXCLUDE constraint, so the overlap refusals
 * here come from the database itself. `actions.ts` is a thin wrapper; a source test at the end checks it calls the guard first.
 */
let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

const NOW = new Date("2026-12-20T10:00:00Z");
const DAY = cairoDay("2027-01-12T12:00:00Z"); // a Tuesday: not in the default Friday/Saturday weekly day off
const KEY = DAY.key;
const at = (h: number, m = 0, day = DAY) => cairoWallClockToUtc(day, h, m);

beforeEach(async () => {
  await t.pg.exec("DELETE FROM availability_slots; DELETE FROM availability_closures; DELETE FROM weekly_days_off");
});

let counter = 0;
async function account(role: Role = "professional") {
  const id = await t.createAuthUser(`a${++counter}-${Math.random().toString(36).slice(2, 7)}@example.test`);
  await t.db.insert(profiles).values({ id, fullName: "Mona Ali", email: `p${id}@example.test`, mobile: `+2010${Math.floor(10_000_000 + Math.random() * 89_999_999)}`, role, preferredLanguage: "ar", termsAcceptedAt: NOW });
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
    await t.db.insert(availabilityClosures).values({ professionalId: pro.id, cairoDate: KEY, wholeDay: true, reason: "private reason" });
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

/* The wrapper ----------------------------------------------------------------------------------------------------- */

describe("actions.ts", () => {
  const source = readFileSync(new URL("../../../src/lib/availability/actions.ts", import.meta.url), "utf8");

  it("is a server-action file whose every action gets its account from requireProfessionalArea, never from the input", () => {
    expect(source.startsWith('"use server"')).toBe(true);
    expect(source).toMatch(/const account = await requireProfessionalArea\(path\)/);
    const actions = [...source.matchAll(/export async function (\w+)\(input/g)].map((m) => m[1]);
    expect(actions).toEqual(["addSlot", "deleteSlot", "blockSlot", "unblockSlot", "loadWeek"]);
    for (const name of actions) expect(source).toMatch(new RegExp(`export async function ${name}\\(input[^)]*\\)[^{]*\\{\\s*return \\w+Core\\(await deps\\("/pro/hours"\\), input \\?\\? \\{\\}\\)`));
  });

  it("does not repeat any rule condition: no window, step, duration or overlap numbers in the action layer", () => {
    for (const file of ["actions.ts", "slot-actions.ts"]) {
      const text = readFileSync(new URL(`../../../src/lib/availability/${file}`, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
      expect(text, file).not.toMatch(/\b(?:30|120|15|22|1440)\b/);
    }
  });
});
