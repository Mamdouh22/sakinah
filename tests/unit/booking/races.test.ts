import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { reserve, persistLifecycle, postgresFailure } from "@/lib/booking/repo";
import { insertClosure, replaceWeeklyDaysOff } from "@/lib/availability/repo";
import { blockSlotCore, deleteSlotCore } from "@/lib/availability/slot-actions";
import type { WriteProbe } from "@/lib/availability/write-lock";
import { bookings } from "@/lib/db/schema";
import { cairoDay } from "@/lib/time";
import type { ClosureInput } from "@/lib/availability/closures";
import { bounded, createBookingHarness, observeBlocked, writeBarrier, type BookingHarness } from "./harness";
import { bookingDb, reservationFixture, reservationAttempt, syntheticReservationSlot, RESERVATION_NOW, RESERVATION_START } from "./fixtures";
import { readSettings, saveSettings } from "@/lib/professional/settings";
import { settingsValues } from "@/lib/validation/rules/booking-settings";

type Fixture = Awaited<ReturnType<typeof reservationFixture>>;
const rollbackMessage = "Synthetic first-writer rollback";
const closureShapes = ["whole", "left", "right", "contains", "adjacentBefore", "adjacentAfter"] as const;
type Shape = typeof closureShapes[number];
function closure(shape: Shape): ClosureInput {
  const day = cairoDay(RESERVATION_START);
  if (shape === "whole") return { day, wholeDay: true };
  const windows = { left: [-30, 30], right: [30, 90], contains: [-30, 90], adjacentBefore: [-60, 0], adjacentAfter: [60, 120] };
  const [start, end] = windows[shape];
  return { day, wholeDay: false, startsAt: new Date(+RESERVATION_START + start * 60_000), endsAt: new Date(+RESERVATION_START + end * 60_000) };
}

describe.skipIf(process.env.SAKINAH_TEST_RUN_LOCAL_POSITIVE !== "1")("Stage 2B coordinated real PostgreSQL B-02 races", () => {
  let h: BookingHarness;
  let clients: BookingHarness["sql"][] = [];
  const connection = async () => { const client = await h.connection(); clients.push(client); return client; };
  beforeAll(async () => { h = await createBookingHarness(); });
  afterEach(async () => { await Promise.all(clients.map((client) => client.end({ timeout: 2 }))); clients = []; });
  afterAll(async () => { if (h) { await h.close(); console.info("Stage 2B races runSchemasCleaned=true; B-06 overlapping open-slot creation remains deferred"); } });

  async function connections() {
    const a = await connection(), b = await connection();
    const [one] = await a`select pg_backend_pid() as pid`, [two] = await b`select pg_backend_pid() as pid`;
    expect(one.pid).not.toBe(two.pid);
    return { a, b, first: one.pid as number, second: two.pid as number, dbA: bookingDb(a), dbB: bookingDb(b) };
  }
  async function final(f: Fixture, booked: boolean, closed: boolean, kind: "weekly" | "closure", custom = false) {
    const [slot] = await h.sql`select state from availability_slots where id=${f.slotId}`;
    expect(slot.state).toBe(booked ? "held" : "open");
    const rows = await h.sql`select * from bookings where original_slot_id=${f.slotId}`;
    expect(rows).toHaveLength(booked ? 1 : 0);
    if (kind === "closure") expect(await h.sql`select id from availability_closures where professional_id=${f.professionalId}`).toHaveLength(closed ? 1 : 0);
    else {
      const [row] = await h.sql`select weekdays from weekly_days_off where professional_id=${f.professionalId}`;
      expect(row?.weekdays).toEqual(closed ? custom ? [0, 2] : [2, 5, 6] : custom ? [0] : undefined);
    }
  }

  /** First is paused after authoritative reads; second must wait on the real parent before its clock/read. */
  async function availabilityRace(kind: "weekly" | "closure", bookingFirst: boolean, rollback: boolean, custom: boolean, shape: Shape = "whole") {
    const f = await reservationFixture(h), c = await connections();
    if (custom) await h.sql`insert into weekly_days_off (professional_id, weekdays, updated_at) values (${f.professionalId}, ARRAY[0]::smallint[], ${RESERVATION_NOW})`;
    const priorHeld = await syntheticReservationSlot(h, f.professionalId, new Date("2027-01-13T08:00Z"));
    const priorConfirmed = await syntheticReservationSlot(h, f.professionalId, new Date("2027-01-13T10:00Z"));
    for (const slotId of [priorHeld, priorConfirmed]) {
      const prior = await reservationAttempt(h, f.professionalId, slotId);
      const saved = await reserve(prior.deps, prior.input);
      if (!saved.ok) throw new Error("Expected prior protected reservation");
      if (slotId === priorConfirmed) {
        const base = { bookingId: saved.booking.id, actor: "client" as const, authorise: () => true, now: () => RESERVATION_NOW };
        expect((await persistLifecycle(prior.deps.db, { ...base, expectedVersion: 1, event: { type: "receiptUpload", now: RESERVATION_NOW } })).ok).toBe(true);
        expect((await persistLifecycle(prior.deps.db, { ...base, actor: "professional", expectedVersion: 2, event: { type: "confirmReceipt", now: RESERVATION_NOW, sessionLink: "https://meet.example.test/protected" } })).ok).toBe(true);
      }
    }
    const protectedBefore = await h.sql`select * from bookings where slot_id in (${priorHeld}, ${priorConfirmed}) order by id`;
    const barrier = writeBarrier("beforeWrite", rollback);
    let secondEntered = false, clock = RESERVATION_NOW, sampled: Date | undefined;
    const waiterProbe: WriteProbe = async (stage) => { if (stage === "afterLock") secondEntered = true; };
    const sampledClock = () => { sampled = clock; return clock; };
    const availability = (db: typeof c.dbA, probe: WriteProbe, now: () => Date) => kind === "weekly"
      ? replaceWeeklyDaysOff(db, { professionalId: f.professionalId, weekdays: custom ? [0, 2] : [2, 5, 6], now, probe })
      : insertClosure(db, { professionalId: f.professionalId, closure: closure(shape), reason: null, now, probe });
    const first = (bookingFirst ? reserve({ ...f.deps, db: c.dbA, probe: barrier.probe }, f.input)
      : availability(c.dbA, barrier.probe, () => RESERVATION_NOW)).catch((error: Error) => ({ rolledBack: error.message }));
    let second: Promise<Awaited<ReturnType<typeof reserve>> | Awaited<ReturnType<typeof replaceWeeklyDaysOff>> | Awaited<ReturnType<typeof insertClosure>>> | undefined;
    try {
      await barrier.arrived();
      if (bookingFirst && kind === "closure") expect(await h.sql`select id from availability_closures where professional_id=${f.professionalId}`).toHaveLength(0);
      second = bookingFirst ? availability(c.dbB, waiterProbe, sampledClock) : reserve({ ...f.deps, db: c.dbB, probe: waiterProbe, now: sampledClock }, f.input);
      await observeBlocked(h.sql, c.second, c.first);
      expect(secondEntered).toBe(false);
      expect(sampled).toBeUndefined();
      const [activity] = await h.sql`select query from pg_stat_activity where pid=${c.second}`;
      expect(activity.query).toMatch(/SELECT id FROM profiles.*FOR NO KEY UPDATE/i);
      clock = new Date(+RESERVATION_NOW + 60_000);
    } finally { barrier.release(); }
    const firstResult = await first, secondResult = await second!;
    expect(sampled).toEqual(clock);
    if (rollback) expect(firstResult).toEqual({ rolledBack: rollbackMessage });
    else expect(firstResult).toMatchObject({ ok: true });
    const adjacent = shape.startsWith("adjacent");
    expect(secondResult.ok).toBe(rollback || adjacent);
    if (!secondResult.ok) expect(secondResult.code).toBe(bookingFirst ? kind === "weekly" ? "weekday.bookedSlots" : "closure.bookedSlots" : "booking.unavailable");
    if (!secondResult.ok && "dates" in secondResult) expect(secondResult.dates).toEqual(["2027-01-12"]);
    if (!secondResult.ok && "slots" in secondResult) expect(secondResult.slots.map((slot) => slot.id)).toEqual([f.slotId]);
    const booked = bookingFirst ? !rollback : secondResult.ok;
    const closed = bookingFirst ? secondResult.ok : !rollback;
    await final(f, booked, closed, kind, custom);
    if (!bookingFirst && secondResult.ok) expect((await h.sql`select created_at from bookings where original_slot_id=${f.slotId}`)[0].created_at).toEqual(clock);
    expect((await h.sql`select id, state from availability_slots where id in (${priorHeld}, ${priorConfirmed})`)
      .sort((a, b) => a.id.localeCompare(b.id)))
      .toEqual([{ id: priorConfirmed, state: "confirmed" }, { id: priorHeld, state: "held" }].sort((a, b) => a.id.localeCompare(b.id)));
    expect(await h.sql`select * from bookings where slot_id in (${priorHeld}, ${priorConfirmed}) order by id`).toEqual(protectedBefore);
  }

  for (const custom of [false, true]) for (const bookingFirst of [false, true]) for (const rollback of [false, true]) {
    it(`weekly ${custom ? "custom row" : "absent/default row"}; ${bookingFirst ? "booking" : "day off"} first; ${rollback ? "rollback" : "commit"}`, () => availabilityRace("weekly", bookingFirst, rollback, custom));
  }

  for (const mode of ["payment", "mixed", "incomplete", "malformed"] as const) for (const bookingFirst of [false, true]) for (const rollback of [false, true]) {
    it(`006 US2.4/15/17/23 settings ${mode}; ${bookingFirst ? "reservation" : "settings"} first; ${rollback ? "rollback" : "commit"}`, async () => {
      const f = await reservationFixture(h), c = await connections();
      const read = await readSettings(bookingDb(h.sql), f.professionalId, f.professionalId);
      if (!read.ok) throw new Error("Synthetic settings unavailable");
      const before = await h.sql`select * from professional_accounts where account_id=${f.professionalId}`;
      const value = { ...settingsValues(read.settings), instapayAddress: mode === "incomplete" ? null : mode === "malformed" ? "name/path@instapay" : "changed@instapay",
        ...(mode === "mixed" ? { priceIndividualMinor: 60000, policyEn: "Changed policy", holdHours: 2, acceptsShortNotice: true } : {}) };
      const barrier = writeBarrier("afterLock", rollback);
      const save = (db: typeof c.dbA, probe?: WriteProbe) => saveSettings(db, f.professionalId, f.professionalId, read.settings.editorVersion, value, probe);
      const first = (bookingFirst ? reserve({ ...f.deps, db: c.dbA, probe: barrier.probe }, f.input) : save(c.dbA, barrier.probe)).catch(error => {
        if (bookingFirst && rollback && error instanceof Error && error.message === rollbackMessage) return { ok: false as const, rolledBack: true };
        throw error;
      });
      let second: ReturnType<typeof reserve> | ReturnType<typeof save> | undefined;
      let sampled = false;
      try {
        await barrier.arrived();
        second = bookingFirst ? save(c.dbB) : reserve({ ...f.deps, db: c.dbB, now: () => { sampled = true; return RESERVATION_NOW; } }, f.input);
        await observeBlocked(h.sql, c.second, c.first);
        if (!bookingFirst) expect(sampled).toBe(false);
      } finally { barrier.release(); }
      const resultA = await first, resultB = await second!;
      const booking = bookingFirst ? resultA : resultB, settings = bookingFirst ? resultB : resultA;
      const saved = mode !== "malformed" && (!rollback || bookingFirst);
      expect(settings.ok).toBe(saved);
      const booked = bookingFirst ? !rollback : !saved || mode === "payment";
      expect(booking.ok).toBe(booked);
      if (!bookingFirst && saved && !booked) expect(booking).toMatchObject({ ok: false, code: mode === "mixed" ? "booking.termsChanged" : "booking.settingsMissing" });
      const rows = await h.sql`select payment_instructions_snapshot,price_minor,terms_revision from bookings where original_slot_id=${f.slotId}`;
      expect(rows).toHaveLength(booked ? 1 : 0);
      if (booked) expect(rows[0]).toMatchObject({ price_minor: 50000, terms_revision: 1, payment_instructions_snapshot: { methods: [{ destination: !bookingFirst && saved ? "changed@instapay" : "synthetic@instapay" }] } });
      expect((await h.sql`select state from availability_slots where id=${f.slotId}`)[0].state).toBe(booked ? "held" : "open");
      if (!saved) expect(await h.sql`select * from professional_accounts where account_id=${f.professionalId}`).toEqual(before);
    });
  }

  it("006 post-wait authoritative clock refuses a reservation after Settings commits at the notice boundary", async () => {
    const f = await reservationFixture(h), c = await connections(), barrier = writeBarrier("afterLock");
    const read = await readSettings(bookingDb(h.sql), f.professionalId, f.professionalId);
    if (!read.ok) throw new Error("Synthetic settings unavailable");
    const first = saveSettings(c.dbA, f.professionalId, f.professionalId, 0, { ...settingsValues(read.settings), instapayAddress: "later@instapay" }, barrier.probe);
    let clock = RESERVATION_NOW, sampled = false;
    let second: ReturnType<typeof reserve> | undefined;
    try {
      await barrier.arrived();
      second = reserve({ ...f.deps, db: c.dbB, now: () => { sampled = true; return clock; } }, f.input);
      await observeBlocked(h.sql, c.second, c.first);
      expect(sampled).toBe(false); clock = new Date(+RESERVATION_START - 3600000);
    } finally { barrier.release(); }
    expect((await first).ok).toBe(true);
    expect(await second!).toMatchObject({ ok: false, code: "booking.unavailable" });
    expect(await h.sql`select id from bookings where original_slot_id=${f.slotId}`).toHaveLength(0);
  });

  it.each([false, true])("006 settings and availability use the same parent gate; Settings first=%s", async settingsFirst => {
    const f = await reservationFixture(h), c = await connections(), barrier = writeBarrier("afterLock");
    const read = await readSettings(bookingDb(h.sql), f.professionalId, f.professionalId);
    if (!read.ok) throw new Error("Synthetic settings unavailable");
    const save = (db: typeof c.dbA, probe?: WriteProbe) => saveSettings(db, f.professionalId, f.professionalId, 0, { ...settingsValues(read.settings), instapayAddress: "locked@instapay" }, probe);
    const close = (db: typeof c.dbA, probe?: WriteProbe) => insertClosure(db, { professionalId: f.professionalId, closure: closure("whole"), reason: null, now: () => RESERVATION_NOW, probe });
    const first = settingsFirst ? save(c.dbA, barrier.probe) : close(c.dbA, barrier.probe);
    let second: ReturnType<typeof insertClosure> | ReturnType<typeof save> | undefined;
    try {
      await barrier.arrived();
      second = settingsFirst ? close(c.dbB) : save(c.dbB);
      await observeBlocked(h.sql, c.second, c.first);
    } finally { barrier.release(); }
    expect((await first).ok).toBe(true); expect((await second!).ok).toBe(true);
  });
  for (const shape of closureShapes) for (const bookingFirst of [false, true]) for (const rollback of [false, true]) {
    it(`closure ${shape}; ${bookingFirst ? "booking empty-set / phantom insert" : "closure insert"} first; ${rollback ? "rollback" : "commit"}`, () => availabilityRace("closure", bookingFirst, rollback, false, shape));
  }

  it.each(["booking", "closure", "weekly"] as const)("%s gate permits unrelated same-professional FK insert and different-professional progress", async (kind) => {
    const f = await reservationFixture(h), other = await reservationFixture(h), c = await connections(), free = await connection();
    const barrier = writeBarrier();
    const first = kind === "booking" ? reserve({ ...f.deps, db: c.dbA, probe: barrier.probe }, f.input)
      : kind === "closure" ? insertClosure(c.dbA, { professionalId: f.professionalId, closure: closure("whole"), reason: null, now: () => RESERVATION_NOW, probe: barrier.probe })
        : replaceWeeklyDaysOff(c.dbA, { professionalId: f.professionalId, weekdays: [2, 5, 6], now: () => RESERVATION_NOW, probe: barrier.probe });
    let competing: ReturnType<typeof reserve> | undefined;
    try {
      await barrier.arrived();
      competing = reserve({ ...f.deps, db: c.dbB }, f.input);
      await observeBlocked(h.sql, c.second, c.first);
      const unrelated = randomUUID();
      await bounded(free`insert into availability_slots (id, professional_id, starts_at, duration_minutes, state, created_at, updated_at)
        values (${unrelated}, ${f.professionalId}, '2027-01-13T12:00Z', 60, 'open', ${RESERVATION_NOW}, ${RESERVATION_NOW})`, "unrelated FK insert commits before gate release");
      expect((await h.sql`select id from availability_slots where id=${unrelated}`)[0].id).toBe(unrelated);
      expect((await bounded(reserve({ ...other.deps, db: bookingDb(free) }, other.input), "different professional reservation")).ok).toBe(true);
    } finally { barrier.release(); }
    expect((await first).ok).toBe(true);
    expect((await competing!).ok).toBe(kind === "booking");
    await final(f, kind === "booking", kind !== "booking", kind === "weekly" ? "weekly" : "closure");
  });

  it.each([false, true])("same slot, %s exact-attempt replay: one owner/reference/cutoff", async (sameAttempt) => {
    const f = await reservationFixture(h), c = await connections();
    const other = sameAttempt ? f : await reservationAttempt(h, f.professionalId, f.slotId);
    const barrier = writeBarrier(), first = reserve({ ...f.deps, db: c.dbA, probe: barrier.probe }, f.input);
    let second: ReturnType<typeof reserve> | undefined;
    try {
      await barrier.arrived();
      second = reserve({ ...other.deps, db: c.dbB }, other.input);
      await observeBlocked(h.sql, c.second, c.first);
    } finally { barrier.release(); }
    const winner = await first, loser = await second!;
    expect(winner.ok).toBe(true);
    if (sameAttempt) expect(loser).toEqual(winner);
    else expect(loser).toEqual({ ok: false, code: "booking.unavailable" });
    expect(await h.sql`select id from bookings where slot_id=${f.slotId}`).toHaveLength(1);
  });

  it("direct concurrent SQL inserts hit bookings_one_active_per_slot", async () => {
    const f = await reservationFixture(h), c = await connections();
    expect((await reserve(f.deps, f.input)).ok).toBe(true);
    const [template] = await f.deps.db.select().from(bookings).where(eq(bookings.attemptId, f.input.attemptId));
    await h.sql`update bookings set status='cancelled' where id=${template.id}`;
    await h.sql`update availability_slots set state='open' where id=${f.slotId}`;
    const a = await reservationAttempt(h, f.professionalId, f.slotId), b = await reservationAttempt(h, f.professionalId, f.slotId);
    const barrier = writeBarrier("afterBookingWrite");
    const first = c.dbA.transaction(async (tx) => {
      await tx.insert(bookings).values({ ...template, id: randomUUID(), attemptId: a.input.attemptId, reference: "TH-CCCCC" });
      await barrier.probe("afterBookingWrite", tx as never);
    });
    let second: Promise<unknown> | undefined;
    try {
      await barrier.arrived();
      second = c.dbB.insert(bookings).values({ ...template, id: randomUUID(), attemptId: b.input.attemptId, reference: "TH-DDDDD" }).then(() => ({ unexpected: true }), postgresFailure);
      await observeBlocked(h.sql, c.second, c.first);
    } finally { barrier.release(); }
    await first;
    expect(await second).toEqual({ code: "23505", constraint: "bookings_one_active_per_slot" });
    expect(await h.sql`select id from bookings where slot_id=${f.slotId} and status in ('awaiting','review','rejected','confirmed')`).toHaveLength(1);
  });

  for (const action of ["delete", "block"] as const) for (const bookingFirst of [false, true]) {
    it(`booking versus ${action}; ${bookingFirst ? "booking" : action} first; no stale success`, async () => {
      const f = await reservationFixture(h), c = await connections(), barrier = writeBarrier("afterSlotWrite");
      const change = action === "delete" ? deleteSlotCore : blockSlotCore;
      const changeOn = (db: typeof c.dbA) => change({ db, account: { id: f.professionalId, role: "professional" }, now: () => RESERVATION_NOW }, { slotId: f.slotId });
      const first = bookingFirst ? reserve({ ...f.deps, db: c.dbA, probe: barrier.probe }, f.input)
        : c.dbA.transaction(async (tx) => { const result = await changeOn(tx as never); await barrier.probe("afterSlotWrite", tx as never); return result; });
      let second: ReturnType<typeof reserve> | ReturnType<typeof changeOn> | undefined;
      try {
        await barrier.arrived();
        second = bookingFirst ? changeOn(c.dbB) : reserve({ ...f.deps, db: c.dbB }, f.input);
        await observeBlocked(h.sql, c.second, c.first);
      } finally { barrier.release(); }
      expect((await first).ok).toBe(true);
      const result = await second!;
      expect(result).toMatchObject({ ok: false, code: bookingFirst ? "slot.protected" : "booking.unavailable" });
      const slots = await h.sql`select state from availability_slots where id=${f.slotId}`;
      expect(slots).toEqual(bookingFirst ? [{ state: "held" }] : action === "delete" ? [] : [{ state: "blocked" }]);
      expect(await h.sql`select id from bookings where original_slot_id=${f.slotId}`).toHaveLength(bookingFirst ? 1 : 0);
    });
  }
});
