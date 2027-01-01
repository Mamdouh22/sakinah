import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { bookings } from "@/lib/db/schema";
import { reserve, readSummary } from "@/lib/booking/repo";
import { confirmedBookingEntitlement } from "@/lib/booking/access";
import { blockSlotCore } from "@/lib/availability/slot-actions";
import { readProfessional } from "@/lib/discovery/repo";
import { readSettings, saveSettings } from "@/lib/professional/settings";
import { settingsValues } from "@/lib/validation/rules/booking-settings";
import { createBookingHarness, type BookingHarness } from "./harness";
import { bookingDb, reservationFixture, reservationAttempt, syntheticReservationSlot, RESERVATION_START } from "./fixtures";

describe.skipIf(process.env.SAKINAH_TEST_RUN_LOCAL_POSITIVE !== "1")("006 synthetic legacy and confirmed compatibility", () => {
  let h: BookingHarness;
  beforeAll(async () => { h = await createBookingHarness(); });
  afterAll(async () => { if (h) { await h.close(); console.info("006 compatibility runSchemasCleaned=true"); } });
  it("T024 legacy six statuses remain unknown, keep original clocks/evidence and terminal slot deletion works", async () => {
    const f = await reservationFixture(h), db = bookingDb(h.sql);
    expect((await reserve(f.deps, f.input)).ok).toBe(true);
    const [template] = await db.select().from(bookings).where(eq(bookings.attemptId, f.input.attemptId));
    const ids: string[] = [];
    for (const [index, status] of (["awaiting", "review", "rejected", "confirmed", "cancelled", "expired"] as const).entries()) {
      const slotId = await syntheticReservationSlot(h, f.professionalId, new Date(+RESERVATION_START + (index + 1) * 7200000));
      const attempt = await reservationAttempt(h, f.professionalId, slotId), id = randomUUID();
      await db.insert(bookings).values({ ...template, id, reference: `TH-AAAA${index + 2}`, attemptId: attempt.input.attemptId, slotId, originalSlotId: slotId,
        paymentInstructionsSnapshot: null, status, sessionStartsAtSnapshot: new Date(+RESERVATION_START + (index + 1) * 7200000),
        sessionLink: status === "confirmed" ? "https://meet.example.test/legacy" : null });
      ids.push(id);
      if (status === "cancelled" || status === "expired") {
        await h.sql`delete from availability_slots where id=${slotId}`;
        expect((await h.sql`select slot_id from bookings where id=${id}`)[0].slot_id).toBeNull();
      }
      const summary = await readSummary(attempt.deps, id);
      expect(summary.ok).toBe(true);
      expect(JSON.stringify(summary)).not.toContain("synthetic@instapay");
    }
    const before = await h.sql`select * from bookings where professional_id=${f.professionalId} order by id`;
    const read = await readSettings(db, f.professionalId, f.professionalId);
    if (!read.ok) throw new Error("Synthetic Settings owner missing");
    expect((await saveSettings(db, f.professionalId, f.professionalId, 0, { ...settingsValues(read.settings), priceIndividualMinor: null, policyEn: null, instapayAddress: null })).ok).toBe(true);
    expect(await h.sql`select * from bookings where professional_id=${f.professionalId} order by id`).toEqual(before);
    for (const id of ids) expect((await h.sql`select payment_instructions_snapshot from bookings where id=${id}`)[0].payment_instructions_snapshot).toBeNull();
    const [confirmed] = await db.select().from(bookings).where(eq(bookings.id, ids[3]));
    const [attempt] = await h.sql`select capability_hash from booking_attempts where id=${confirmed.attemptId}`;
    expect(confirmedBookingEntitlement(confirmed, { capabilityHash: attempt.capability_hash, initiatingClientAccountId: null }, { kind: "guest", capabilityHash: attempt.capability_hash })).toMatchObject({ sessionLink: "https://meet.example.test/legacy", startsAt: confirmed.sessionStartsAtSnapshot });
  });
  it("T024 newly confirmed instructions/time/link survive Settings edits, availability refusal and visibility loss", async () => {
    const f = await reservationFixture(h), db = bookingDb(h.sql);
    expect((await reserve(f.deps, f.input)).ok).toBe(true);
    await h.sql`update bookings set status='confirmed',session_link='https://meet.example.test/current' where attempt_id=${f.input.attemptId}`;
    await h.sql`update availability_slots set state='confirmed' where id=${f.slotId}`;
    const before = await h.sql`select * from bookings where attempt_id=${f.input.attemptId}`;
    await expect(h.sql`update bookings set payment_instructions_snapshot=null where attempt_id=${f.input.attemptId}`).rejects.toMatchObject({ code: "23514" });
    const read = await readSettings(db, f.professionalId, f.professionalId);
    if (!read.ok) throw new Error("Synthetic Settings owner missing");
    expect((await saveSettings(db, f.professionalId, f.professionalId, 0, { ...settingsValues(read.settings), priceIndividualMinor: 60000, policyEn: "Different policy", instapayAddress: "different@instapay" })).ok).toBe(true);
    expect(await blockSlotCore({ db, account: { id: f.professionalId, role: "professional" }, now: f.deps.now }, { slotId: f.slotId })).toMatchObject({ ok: false, code: "slot.protected" });
    await h.sql`update profiles set role='client' where id=${f.professionalId}`;
    expect(await readProfessional(db, f.professionalId)).toBeNull();
    expect(await h.sql`select * from bookings where attempt_id=${f.input.attemptId}`).toEqual(before);
    const [row] = await db.select().from(bookings).where(eq(bookings.attemptId, f.input.attemptId));
    expect(confirmedBookingEntitlement(row, { capabilityHash: f.deps.authority.kind === "guest" ? f.deps.authority.capabilityHash : "", initiatingClientAccountId: null }, f.deps.authority)).toMatchObject({ sessionLink: "https://meet.example.test/current", startsAt: row.sessionStartsAtSnapshot });
  });
});
