import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  deleteClosure,
  deleteOpenSlot,
  findOverlappingSlots,
  insertClosure,
  insertSlot,
  moveSlotState,
  readMonthHeat,
  readUpcomingClosures,
  readVisibleOpenSlots,
  readWeek,
  readWeeklyDaysOff,
  replaceWeeklyDaysOff,
} from "@/lib/availability/repo";
import { isHiddenByClosures } from "@/lib/availability/closures";
import * as schema from "@/lib/db/schema";
import { availabilitySlots } from "@/lib/db/schema";
import type { AppDb } from "@/lib/db/types";
import { cairoDay, cairoWallClockToUtc, shiftDays } from "@/lib/time";

/**
 * Repository tests against a REAL Postgres, not PGlite (tasks.md "Open Technical Question: repo-test database").
 * They use the Supabase project in DATABASE_DIRECT_URL (from .env.local; the address is never printed) but only inside a
 * throwaway schema, `availability_test`, which holds a stub `profiles` table and the three tables of migrations
 * 0008/0009, applied from the real files. The schema is dropped when the file finishes. Nothing in `public`, `auth`,
 * Vault or pg_cron is read or written. The one project-wide step is enabling the btree_gist extension, which
 * migration 0009 does for the real schema anyway (owner approved, 2026-12-23).
 * Needs a session or direct address (not the transaction pooler): the search path is set once per connection.
 */
const TEST_SCHEMA = "availability_test";
const FOLDER = resolve(process.cwd(), "drizzle");

try {
  process.loadEnvFile(resolve(process.cwd(), ".env.local"));
} catch {
  // No .env.local: the check in beforeAll says what is missing.
}

let pg: postgres.Sql;
let db: AppDb;

/** Applies a migration file to the test schema only: the `public` schema name becomes the test schema, statement by statement. */
async function applyMigration(name: string) {
  const sqlText = readFileSync(resolve(FOLDER, `${name}.sql`), "utf8").replaceAll('"public".', `"${TEST_SCHEMA}".`);
  for (const statement of sqlText.split("--> statement-breakpoint")) if (statement.trim()) await pg.unsafe(statement);
}

beforeAll(async () => {
  const url = process.env.DATABASE_DIRECT_URL ?? "";
  if (!url || /YOUR_|GENERATE_/.test(url)) throw new Error("DATABASE_DIRECT_URL is missing or still a placeholder in .env.local: the repository tests need a real Postgres.");
  pg = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
  // The extension goes where Supabase keeps extensions, outside the throwaway schema, so dropping the schema never drops it.
  const [hasExtensionsSchema] = await pg`select 1 as ok from pg_namespace where nspname = 'extensions'`;
  await pg.unsafe(`CREATE EXTENSION IF NOT EXISTS btree_gist${hasExtensionsSchema ? " WITH SCHEMA extensions" : ""}`);
  await pg.unsafe(`DROP SCHEMA IF EXISTS ${TEST_SCHEMA} CASCADE`);
  await pg.unsafe(`CREATE SCHEMA ${TEST_SCHEMA}`);
  await pg.unsafe(`SET search_path TO ${TEST_SCHEMA}`);
  await pg.unsafe(`CREATE TABLE profiles (id uuid PRIMARY KEY DEFAULT gen_random_uuid())`);
  await applyMigration("0008_availability_tables");
  await applyMigration("0009_availability_constraints_rls");
  db = drizzle(pg, { schema }) as unknown as AppDb;
});

afterAll(async () => {
  if (!pg) return;
  await pg.unsafe(`DROP SCHEMA IF EXISTS ${TEST_SCHEMA} CASCADE`);
  await pg.end();
});

beforeEach(async () => {
  await pg.unsafe(`TRUNCATE availability_slots, weekly_days_off, availability_closures, profiles CASCADE`);
});

async function addProfile(): Promise<string> {
  const [row] = await pg<{ id: string }[]>`insert into profiles default values returning id`;
  return row.id;
}

/** Runs statement text that must fail and returns what the database said. */
async function refused(statement: string, ...params: unknown[]) {
  try {
    await pg.unsafe(statement, params as never[]);
  } catch (error) {
    const e = error as { code?: string; constraint_name?: string; message?: string };
    return { code: e.code, constraint: e.constraint_name, message: e.message ?? "" };
  }
  throw new Error("expected the statement to fail");
}

const DAY = cairoDay("2027-01-12T12:00:00Z");
const at = (h: number, m = 0, day = DAY) => cairoWallClockToUtc(day, h, m);

/** Writes a slot in any state directly (this slice's own code writes only open and blocked). */
async function seedSlot(professionalId: string, h: number, m: number, durationMinutes: number, state: "open" | "held" | "confirmed" | "blocked" = "open", day = DAY) {
  const [row] = await db.insert(availabilitySlots).values({ professionalId, startsAt: at(h, m, day), durationMinutes, state }).returning();
  return row;
}

describe("the overlap EXCLUDE constraint (FR-004, research R-01)", () => {
  it.each(["open", "held", "confirmed", "blocked"] as const)("refuses a slot that overlaps an existing %s slot", async (state) => {
    const pro = await addProfile();
    await seedSlot(pro, 10, 0, 60, state);
    for (const [h, m, d] of [[10, 0, 60], [10, 30, 60], [9, 30, 60], [10, 15, 30], [9, 0, 120]] as const) {
      expect(await insertSlot(db, { professionalId: pro, startsAt: at(h, m), durationMinutes: d }), `${h}:${m} for ${d}`).toEqual({ ok: false, code: "slot.overlap" });
    }
  });

  it("is the database that refuses, not only the repository: a hand-written insert fails with an exclusion violation", async () => {
    const pro = await addProfile();
    await seedSlot(pro, 10, 0, 60);
    const failure = await refused(`INSERT INTO availability_slots (professional_id, starts_at, duration_minutes) VALUES ($1, $2, 45)`, pro, at(10, 30).toISOString());
    expect(failure.code).toBe("23P01");
    expect(failure.constraint).toBe("availability_slots_no_overlap");
  });

  it("accepts slots that exactly abut, with zero gap, before and after (FR-017)", async () => {
    const pro = await addProfile();
    await seedSlot(pro, 10, 0, 60);
    expect((await insertSlot(db, { professionalId: pro, startsAt: at(11, 0), durationMinutes: 60 })).ok).toBe(true);
    expect((await insertSlot(db, { professionalId: pro, startsAt: at(9, 0), durationMinutes: 60 })).ok).toBe(true);
    expect((await insertSlot(db, { professionalId: pro, startsAt: at(12, 0), durationMinutes: 30 })).ok).toBe(true);
  });

  it("only compares a professional's own slots", async () => {
    const [a, b] = [await addProfile(), await addProfile()];
    await seedSlot(a, 10, 0, 60);
    expect((await insertSlot(db, { professionalId: b, startsAt: at(10, 0), durationMinutes: 60 })).ok).toBe(true);
  });

  it("allows the same time again once the first slot is deleted", async () => {
    const pro = await addProfile();
    const first = await insertSlot(db, { professionalId: pro, startsAt: at(10, 0), durationMinutes: 60 });
    expect(first.ok && (await deleteOpenSlot(db, { slotId: first.slot.id, professionalId: pro }))).toBe(true);
    expect((await insertSlot(db, { professionalId: pro, startsAt: at(10, 0), durationMinutes: 60 })).ok).toBe(true);
  });
});

describe("the CHECK constraints", () => {
  it("duration: 30 and 120 pass, 29 and 121 are refused (FR-002)", async () => {
    const pro = await addProfile();
    const insert = (minutes: number, hour: number) => refused.bind(null, `INSERT INTO availability_slots (professional_id, starts_at, duration_minutes) VALUES ($1, $2, ${minutes})`, pro, at(hour).toISOString());
    for (const minutes of [29, 121, 0]) {
      const failure = await insert(minutes, 6)();
      expect(failure.code, `${minutes}`).toBe("23514");
      expect(failure.constraint).toBe("availability_slots_duration_check");
    }
    await pg.unsafe(`INSERT INTO availability_slots (professional_id, starts_at, duration_minutes) VALUES ($1, $2, 30), ($1, $3, 120)`, [pro, at(6).toISOString(), at(8).toISOString()]);
  });

  describe("weekly_days_off.weekdays", () => {
    it.each([["{7}"], ["{-1}"], ["{0,9}"]])("refuses %s as out of range", async (value) => {
      const failure = await refused(`INSERT INTO weekly_days_off (professional_id, weekdays) VALUES ($1, $2::smallint[])`, await addProfile(), value);
      expect(failure.constraint).toBe("weekly_days_off_weekdays_range_check");
    });
    it.each([["{5,5}"], ["{6,5}"], ["{1,3,2}"]])("refuses %s as duplicated or out of order", async (value) => {
      const failure = await refused(`INSERT INTO weekly_days_off (professional_id, weekdays) VALUES ($1, $2::smallint[])`, await addProfile(), value);
      expect(failure.constraint).toBe("weekly_days_off_weekdays_sorted_check");
    });
    it("accepts none, a sorted set and all seven, and defaults to Friday and Saturday (FR-008)", async () => {
      for (const value of ["{}", "{0}", "{1,3,6}", "{0,1,2,3,4,5,6}"]) {
        const pro = await addProfile();
        await pg.unsafe(`INSERT INTO weekly_days_off (professional_id, weekdays) VALUES ($1, $2::smallint[])`, [pro, value]);
      }
      const pro = await addProfile();
      await pg.unsafe(`INSERT INTO weekly_days_off (professional_id) VALUES ($1)`, [pro]);
      expect(await readWeeklyDaysOff(db, pro)).toEqual([5, 6]);
    });
  });

  describe("availability_closures shape", () => {
    const insert = `INSERT INTO availability_closures (professional_id, cairo_date, whole_day, starts_at, ends_at) VALUES ($1, '2027-01-12', $2, $3, $4)`;
    it.each([
      ["a whole day with a start time", true, at(9), null],
      ["a whole day with an end time", true, null, at(10)],
      ["a part day with no times", false, null, null],
      ["a part day with only a start", false, at(9), null],
      ["a part day that ends where it starts", false, at(9), at(9)],
      ["a part day that ends before it starts", false, at(10), at(9)],
    ])("refuses %s", async (_why, wholeDay, start, end) => {
      const failure = await refused(insert, await addProfile(), wholeDay, start?.toISOString() ?? null, end?.toISOString() ?? null);
      expect(failure.constraint).toBe("availability_closures_shape_check");
    });
    it("accepts a whole day without times and a part day with an end after the start", async () => {
      const pro = await addProfile();
      await pg.unsafe(insert, [pro, true, null, null]);
      await pg.unsafe(insert, [pro, false, at(9).toISOString(), at(10).toISOString()]);
    });
  });
});

describe("row security (research R-06, same pattern as 0001 and 0006)", () => {
  it("is on for the three tables, with no policy", async () => {
    const rows = await pg<{ relname: string; relrowsecurity: boolean }[]>`
      select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = ${TEST_SCHEMA} and c.relname in ('availability_slots', 'weekly_days_off', 'availability_closures')`;
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.relrowsecurity)).toBe(true);
    expect(await pg`select 1 from pg_policies where schemaname = ${TEST_SCHEMA}`).toHaveLength(0);
  });
});

describe("reads", () => {
  it("readWeek returns the Cairo week's slots in order, in every state, with its closures and the weekly days off", async () => {
    const pro = await addProfile();
    const sunday = shiftDays(DAY, -DAY.weekday);
    await seedSlot(pro, 11, 0, 60, "held", shiftDays(DAY, 1)); // a day with no closure
    await seedSlot(pro, 9, 0, 60, "open");
    await seedSlot(pro, 9, 0, 60, "open", shiftDays(sunday, 7)); // next week
    await seedSlot(pro, 9, 0, 60, "open", shiftDays(sunday, -1)); // last Saturday
    await insertClosure(db, { professionalId: pro, closure: { wholeDay: true, day: DAY }, reason: "private" });
    await insertClosure(db, { professionalId: pro, closure: { wholeDay: true, day: shiftDays(sunday, 7) }, reason: null });
    const week = await readWeek(db, pro, sunday);
    expect(week.slots.map((s) => [s.startsAt.toISOString(), s.state])).toEqual([[at(9).toISOString(), "open"], [at(11, 0, shiftDays(DAY, 1)).toISOString(), "held"]]);
    expect(week.closures).toHaveLength(1);
    expect(week.weekdaysOff).toEqual([5, 6]);
    expect(Object.keys(week.closures[0])).not.toContain("reason"); // FR-016: the week view never selects the reason
  });

  it("findOverlappingSlots finds overlaps in any state and not a slot that only abuts", async () => {
    const pro = await addProfile();
    await seedSlot(pro, 9, 0, 60, "blocked");
    await seedSlot(pro, 10, 0, 60, "held");
    await seedSlot(pro, 11, 0, 60, "open");
    const found = await findOverlappingSlots(db, pro, at(9, 30), at(11, 0));
    expect(found.map((s) => s.state)).toEqual(["blocked", "held"]);
  });

  it("readUpcomingClosures returns the owner's own closures, soonest first, with the reason, and not other professionals' (FR-016)", async () => {
    const [mine, other] = [await addProfile(), await addProfile()];
    await insertClosure(db, { professionalId: mine, closure: { wholeDay: true, day: shiftDays(DAY, 3) }, reason: "later" });
    await insertClosure(db, { professionalId: mine, closure: { wholeDay: true, day: DAY }, reason: "sooner" });
    await insertClosure(db, { professionalId: mine, closure: { wholeDay: true, day: shiftDays(DAY, -3) }, reason: "past" });
    await insertClosure(db, { professionalId: other, closure: { wholeDay: true, day: DAY }, reason: "not mine" });
    expect((await readUpcomingClosures(db, mine, DAY)).map((c) => c.reason)).toEqual(["sooner", "later"]);
  });
});

describe("slot writes", () => {
  it("moveSlotState and deleteOpenSlot only act on the owner's slot in the expected state", async () => {
    const [pro, other] = [await addProfile(), await addProfile()];
    const open = await seedSlot(pro, 9, 0, 60);
    const held = await seedSlot(pro, 11, 0, 60, "held");
    const now = new Date("2026-12-23T10:00:00Z");
    expect(await moveSlotState(db, { slotId: open.id, professionalId: other, from: "open", to: "blocked", now })).toBeNull(); // not theirs
    expect(await moveSlotState(db, { slotId: held.id, professionalId: pro, from: "open", to: "blocked", now })).toBeNull(); // held is never moved
    expect(await moveSlotState(db, { slotId: open.id, professionalId: pro, from: "blocked", to: "open", now })).toBeNull(); // wrong state
    expect((await moveSlotState(db, { slotId: open.id, professionalId: pro, from: "open", to: "blocked", now }))?.state).toBe("blocked");
    expect(await deleteOpenSlot(db, { slotId: open.id, professionalId: pro })).toBe(false); // blocked is not open
    expect(await deleteOpenSlot(db, { slotId: held.id, professionalId: pro })).toBe(false);
    expect(await deleteOpenSlot(db, { slotId: held.id, professionalId: other })).toBe(false);
    expect((await moveSlotState(db, { slotId: open.id, professionalId: pro, from: "blocked", to: "open", now }))?.state).toBe("open");
    expect(await deleteOpenSlot(db, { slotId: open.id, professionalId: pro })).toBe(true);
    expect((await db.select().from(availabilitySlots)).map((s) => s.id)).toEqual([held.id]); // the held slot is untouched throughout
  });
});

describe("weekly days off writes (FR-009, FR-013)", () => {
  const NOW = new Date("2026-12-23T10:00:00Z");
  const FRIDAY = cairoDay("2027-01-15T12:00:00Z");

  it("refuses to add a weekday that has a future held or confirmed slot, names the date, and writes nothing", async () => {
    const pro = await addProfile();
    const booked = await seedSlot(pro, 10, 0, 60, "confirmed", shiftDays(DAY, 1)); // Wednesday 2027-01-13
    const refusal = await replaceWeeklyDaysOff(db, { professionalId: pro, weekdays: [3, 5, 6], now: NOW });
    expect(refusal).toEqual({ ok: false, code: "weekday.bookedSlots", dates: ["2027-01-13"] });
    expect(await readWeeklyDaysOff(db, pro)).toEqual([5, 6]);
    expect((await db.select().from(availabilitySlots))[0]).toEqual(booked);
  });

  it("accepts the change when the booked slot is on a weekday that is not being added, or the added weekday has only open slots", async () => {
    const pro = await addProfile();
    await seedSlot(pro, 10, 0, 60, "confirmed", FRIDAY); // already a day off by default, so not "newly added"
    await seedSlot(pro, 10, 0, 60, "open", shiftDays(DAY, 1));
    expect(await replaceWeeklyDaysOff(db, { professionalId: pro, weekdays: [3, 5, 6], now: NOW })).toEqual({ ok: true, weekdays: [3, 5, 6] });
    expect(await readWeeklyDaysOff(db, pro)).toEqual([3, 5, 6]);
    expect(await replaceWeeklyDaysOff(db, { professionalId: pro, weekdays: [], now: NOW })).toEqual({ ok: true, weekdays: [] });
    expect(await readWeeklyDaysOff(db, pro)).toEqual([]);
  });
});

describe("closure writes (FR-011, FR-013, research R-02)", () => {
  it("refuses a closure over a held slot, returns the covered slots, and writes nothing", async () => {
    const pro = await addProfile();
    const held = await seedSlot(pro, 10, 0, 60, "held");
    await seedSlot(pro, 12, 0, 60, "open");
    const refusal = await insertClosure(db, { professionalId: pro, closure: { wholeDay: false, day: DAY, startsAt: at(9, 30), endsAt: at(10, 30) }, reason: null });
    expect(refusal.ok).toBe(false);
    if (!refusal.ok) expect(refusal.slots.map((s) => s.id)).toEqual([held.id]);
    expect(await readUpcomingClosures(db, pro, DAY)).toHaveLength(0);
  });

  it("adds a closure over open and blocked slots without writing to them, hides them when read, and shows them again when it is removed (SC-006)", async () => {
    const pro = await addProfile();
    await seedSlot(pro, 9, 0, 60, "open");
    await seedSlot(pro, 11, 0, 60, "blocked");
    const before = await db.select().from(availabilitySlots);
    const first = await insertClosure(db, { professionalId: pro, closure: { wholeDay: true, day: DAY }, reason: "x" });
    const second = await insertClosure(db, { professionalId: pro, closure: { wholeDay: false, day: DAY, startsAt: at(8), endsAt: at(10) }, reason: null });
    expect(first.ok && second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(await db.select().from(availabilitySlots)).toEqual(before); // R-02: slot rows are byte-for-byte unchanged

    const hidden = async () => {
      const stored = (await readUpcomingClosures(db, pro, DAY)).map((c) => (c.wholeDay ? { wholeDay: true as const, day: cairoDay(`${c.cairoDate}T12:00:00Z`) } : { wholeDay: false as const, day: cairoDay(`${c.cairoDate}T12:00:00Z`), startsAt: c.startsAt!, endsAt: c.endsAt! }));
      return isHiddenByClosures(before[0], stored);
    };
    expect(await hidden()).toBe(true);
    expect(await deleteClosure(db, { closureId: first.id, professionalId: pro })).toBe(true);
    expect(await hidden()).toBe(true); // still hidden by the part-day closure
    expect(await deleteClosure(db, { closureId: second.id, professionalId: pro })).toBe(true);
    expect(await hidden()).toBe(false);
    expect(await db.select().from(availabilitySlots)).toEqual(before);
  });

  it("deleteClosure only removes the owner's closure", async () => {
    const [pro, other] = [await addProfile(), await addProfile()];
    const made = await insertClosure(db, { professionalId: pro, closure: { wholeDay: true, day: DAY }, reason: null });
    if (!made.ok) throw new Error("setup");
    expect(await deleteClosure(db, { closureId: made.id, professionalId: other })).toBe(false);
    expect(await readUpcomingClosures(db, pro, DAY)).toHaveLength(1);
  });
});

describe("the read-time visibility query (FR-012, SC-006, research R-02; tasks.md T042, T043)", () => {
  const dayStart = at(0);
  const nextDay = at(0, 0, shiftDays(DAY, 1));
  const visible = async (pro: string) => (await readVisibleOpenSlots(db, pro, dayStart, nextDay)).map((s) => s.startsAt.toISOString());
  const iso = (h: number, m = 0) => at(h, m).toISOString();

  it("returns open slots only: a blocked, held or confirmed slot is never offered", async () => {
    const pro = await addProfile();
    await seedSlot(pro, 9, 0, 60, "open");
    await seedSlot(pro, 10, 0, 60, "blocked");
    await seedSlot(pro, 11, 0, 60, "held");
    await seedSlot(pro, 12, 0, 60, "confirmed");
    expect(await visible(pro)).toEqual([iso(9)]);
  });

  it("hides an open slot inside a whole-day closure and inside a part-day closure, and only the covered ones", async () => {
    const pro = await addProfile();
    await seedSlot(pro, 9, 0, 60);
    await seedSlot(pro, 14, 0, 60);
    const part = await insertClosure(db, { professionalId: pro, closure: { wholeDay: false, day: DAY, startsAt: at(8, 30), endsAt: at(9, 30) }, reason: null });
    expect(part.ok).toBe(true);
    expect(await visible(pro)).toEqual([iso(14)]);
    const whole = await insertClosure(db, { professionalId: pro, closure: { wholeDay: true, day: DAY }, reason: null });
    expect(whole.ok).toBe(true);
    expect(await visible(pro)).toEqual([]);
  });

  it("hides an open slot on a weekly day off, by its Cairo weekday, and shows it when the weekday is removed", async () => {
    const pro = await addProfile();
    await seedSlot(pro, 9, 0, 60);
    expect(DAY.weekday).toBe(2);
    expect(await visible(pro)).toEqual([iso(9)]); // default Friday and Saturday: a Tuesday is a working day
    expect((await replaceWeeklyDaysOff(db, { professionalId: pro, weekdays: [2, 5, 6], now: new Date("2026-12-20T10:00:00Z") })).ok).toBe(true);
    expect(await visible(pro)).toEqual([]);
    expect((await replaceWeeklyDaysOff(db, { professionalId: pro, weekdays: [5, 6], now: new Date("2026-12-20T10:00:00Z") })).ok).toBe(true);
    expect(await visible(pro)).toEqual([iso(9)]);
  });

  it("two closures over the same date: removing one leaves the slot hidden by the other; removing the last restores it unchanged (spec Edge Cases, SC-006)", async () => {
    const pro = await addProfile();
    const slot = await seedSlot(pro, 9, 0, 60);
    const a = await insertClosure(db, { professionalId: pro, closure: { wholeDay: true, day: DAY }, reason: "one" });
    const b = await insertClosure(db, { professionalId: pro, closure: { wholeDay: false, day: DAY, startsAt: at(8), endsAt: at(10) }, reason: "two" });
    if (!a.ok || !b.ok) throw new Error("setup");
    expect(await visible(pro)).toEqual([]);
    expect(await deleteClosure(db, { closureId: a.id, professionalId: pro })).toBe(true);
    expect(await visible(pro)).toEqual([]); // still hidden by the second
    expect(await deleteClosure(db, { closureId: b.id, professionalId: pro })).toBe(true);
    const back = await readVisibleOpenSlots(db, pro, dayStart, nextDay);
    expect(back).toEqual([slot]); // the very same row, byte for byte (nothing was ever written to it)
  });

  it("a weekly day off and a closure on the same date: removing the closure leaves the weekly day off in force", async () => {
    const pro = await addProfile();
    await seedSlot(pro, 9, 0, 60);
    await replaceWeeklyDaysOff(db, { professionalId: pro, weekdays: [2], now: new Date("2026-12-20T10:00:00Z") });
    const closure = await insertClosure(db, { professionalId: pro, closure: { wholeDay: true, day: DAY }, reason: null });
    if (!closure.ok) throw new Error("setup");
    await deleteClosure(db, { closureId: closure.id, professionalId: pro });
    expect(await visible(pro)).toEqual([]);
  });

  it("reads only the professional's own slots and closures, and never returns the private reason", async () => {
    const [pro, other] = [await addProfile(), await addProfile()];
    await seedSlot(pro, 9, 0, 60);
    await seedSlot(other, 9, 0, 60);
    await insertClosure(db, { professionalId: other, closure: { wholeDay: true, day: DAY }, reason: "private note" });
    const rows = await readVisibleOpenSlots(db, pro, dayStart, nextDay);
    expect(rows).toHaveLength(1); // the other professional's closure does not hide this one's slot
    expect(JSON.stringify(rows)).not.toContain("private note");
    expect(await readVisibleOpenSlots(db, other, dayStart, nextDay)).toEqual([]);
  });
});

describe("the calendar heat month read (FR-018, quickstart Open Technical Question 4)", () => {
  const from = cairoDay("2027-01-10T12:00:00Z");
  const to = shiftDays(from, 7); // [10 Jan, 17 Jan)

  it("groups the slots by their Cairo date, in one read for the whole range, and leaves blocked ones out", async () => {
    const pro = await addProfile();
    for (const h of [8, 9, 10]) await seedSlot(pro, h, 0, 60);
    await seedSlot(pro, 11, 0, 60, "held");
    await seedSlot(pro, 12, 0, 60, "blocked"); // pulled from sale: not counted
    await seedSlot(pro, 9, 0, 60, "confirmed", shiftDays(DAY, 3));
    const heat = await readMonthHeat(db, pro, from, to);
    expect(heat.counts).toEqual({ [DAY.key]: 4, [shiftDays(DAY, 3).key]: 1 });
  });

  it("uses the Cairo date, not the UTC date: 00:30 in Cairo belongs to its own day, summer or winter", async () => {
    const pro = await addProfile();
    const winter = shiftDays(DAY, 1);
    await seedSlot(pro, 0, 30, 30, "open", winter); // 22:30 UTC the evening before
    await seedSlot(pro, 23, 30, 30, "open", winter); // 21:30 UTC, still the same Cairo day
    const summer = cairoDay("2027-07-14T12:00:00Z");
    await seedSlot(pro, 0, 30, 30, "open", summer);
    const w = await readMonthHeat(db, pro, from, to);
    expect(w.counts).toEqual({ [winter.key]: 2 });
    const s = await readMonthHeat(db, pro, shiftDays(summer, -3), shiftDays(summer, 4));
    expect(s.counts).toEqual({ [summer.key]: 1 });
  });

  it("covers the range as half-open: the first day is in, the day it ends on is out", async () => {
    const pro = await addProfile();
    await seedSlot(pro, 6, 0, 30, "open", from);
    await seedSlot(pro, 6, 0, 30, "open", to);
    await seedSlot(pro, 21, 30, 30, "open", shiftDays(from, -1));
    expect((await readMonthHeat(db, pro, from, to)).counts).toEqual({ [from.key]: 1 });
  });

  it("marks a whole-day closure and the weekly days off, not a part-day closure, and never reads the reason or another professional's rows", async () => {
    const [pro, other] = [await addProfile(), await addProfile()];
    await seedSlot(other, 9, 0, 60);
    await insertClosure(db, { professionalId: other, closure: { wholeDay: true, day: shiftDays(DAY, 1) }, reason: "someone else" });
    await insertClosure(db, { professionalId: pro, closure: { wholeDay: true, day: DAY }, reason: "private note" });
    await insertClosure(db, { professionalId: pro, closure: { wholeDay: false, day: shiftDays(DAY, 2), startsAt: at(10, 0, shiftDays(DAY, 2)), endsAt: at(12, 0, shiftDays(DAY, 2)) }, reason: null });
    const heat = await readMonthHeat(db, pro, from, to);
    expect(heat.closedDates).toEqual([DAY.key]);
    expect(heat.counts).toEqual({});
    expect(heat.weekdaysOff).toEqual([5, 6]); // the Friday and Saturday default (FR-008)
    expect(JSON.stringify(heat)).not.toContain("private note");
    await replaceWeeklyDaysOff(db, { professionalId: pro, weekdays: [2], now: new Date("2026-12-20T10:00:00Z") });
    expect((await readMonthHeat(db, pro, from, to)).weekdaysOff).toEqual([2]);
  });
});
