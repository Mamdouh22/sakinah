import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readForm, reserve } from "@/lib/booking/repo";
import { readSettings, saveSettings } from "@/lib/professional/settings";
import { settingsValues } from "@/lib/validation/rules/booking-settings";
import { createBookingHarness, type BookingHarness } from "./harness";
import { bookingDb, reservationFixture, reservationAttempt, syntheticReservationSlot, RESERVATION_START } from "./fixtures";

describe.skipIf(process.env.SAKINAH_TEST_RUN_LOCAL_POSITIVE !== "1")("006 creation-time payment evidence", () => {
  let h: BookingHarness;
  beforeAll(async () => { h = await createBookingHarness(); });
  afterAll(async () => { if (h) { await h.close(); console.info("006 snapshots runSchemasCleaned=true"); } });
  it("US2.5/8/9/14/15/24 preserves old instructions, uses new current methods, never exposes them on the form", async () => {
    const f = await reservationFixture(h), db = bookingDb(h.sql);
    const form = await readForm(f.deps, f.input.attemptId, "en");
    expect(form.ok).toBe(true);
    expect(JSON.stringify(form)).not.toContain("synthetic@instapay");
    const injected = { ...f.input, paymentInstructionsSnapshot: { schemaVersion: 1, methods: [{ type: "instapay", destination: "caller@instapay" }] } };
    expect((await reserve(f.deps, injected)).ok).toBe(true);
    const [before] = await h.sql`select * from bookings where attempt_id=${f.input.attemptId}`;
    const settings = await readSettings(db, f.professionalId, f.professionalId);
    if (!settings.ok) throw new Error("Synthetic owner missing");
    expect(await saveSettings(db, f.professionalId, f.professionalId, 0, { ...settingsValues(settings.settings), instapayAddress: "new@InstaPay", vodafoneCashNumber: "01012345678" })).toMatchObject({ ok: true, settings: { bookingTermsRevision: 1 } });
    const slot = await syntheticReservationSlot(h, f.professionalId, new Date(+RESERVATION_START + 2 * 3600000));
    const next = await reservationAttempt(h, f.professionalId, slot);
    expect((await reserve(next.deps, next.input)).ok).toBe(true);
    expect(await h.sql`select * from bookings where id=${before.id}`).toEqual([before]);
    expect(before.payment_instructions_snapshot).toEqual({ schemaVersion: 1, methods: [{ type: "instapay", destination: "synthetic@instapay" }] });
    expect((await h.sql`select payment_instructions_snapshot from bookings where attempt_id=${next.input.attemptId}`)[0].payment_instructions_snapshot).toEqual({ schemaVersion: 1, methods: [{ type: "instapay", destination: "new@InstaPay" }, { type: "vodafone_cash", destination: "+201012345678" }] });
    expect(await reserve({ ...f.deps, now: () => new Date("2030-01-01Z") }, f.input)).toMatchObject({ ok: true, booking: { id: before.id } });
    expect(await h.sql`select * from bookings where id=${before.id}`).toEqual([before]);
  });
  it.each(["instapay", "wallet", "both", "neither", "price", "policy"])("US2.2/10/11/12/13/16/18 creation prerequisites: %s", async mode => {
    const f = await reservationFixture(h);
    await h.sql`update professional_accounts set instapay_address=${mode === "instapay" || mode === "both" ? "name@instapay" : null},
      vodafone_cash_number=${mode === "wallet" || mode === "both" ? "+201012345678" : null},
      price_individual_minor=${mode === "price" ? null : 50000}, policy_en=${mode === "policy" ? null : "Synthetic policy"}, booking_terms_revision=2 where account_id=${f.professionalId}`;
    // All modes with missing prerequisites refuse before terms redisplay or any hold.
    const valid = ["instapay", "wallet", "both"].includes(mode);
    const form = valid ? await readForm(f.deps, f.input.attemptId, "en") : null;
    const input = form?.ok && "form" in form && form.form ? { ...f.input, acceptedOfferId: form.form.offer.offerId } : f.input;
    const result = await reserve(f.deps, input);
    expect(result.ok).toBe(valid);
    if (!valid) expect(result).toEqual({ ok: false, code: "booking.settingsMissing" });
    expect((await h.sql`select state from availability_slots where id=${f.slotId}`)[0].state).toBe(valid ? "held" : "open");
    expect(await h.sql`select id from bookings where original_slot_id=${f.slotId}`).toHaveLength(valid ? 1 : 0);
  });
  it("US2.4/17 mixed terms/payment edits require fresh independent acceptances; exact replay never replaces evidence", async () => {
    const f = await reservationFixture(h);
    await h.sql`update professional_accounts set price_individual_minor=60000, policy_en='Changed policy', instapay_address='changed@instapay', booking_terms_revision=2 where account_id=${f.professionalId}`;
    const stale = await reserve(f.deps, f.input);
    expect(stale).toMatchObject({ ok: false, code: "booking.termsChanged" });
    if (stale.ok || !stale.offer) throw new Error("Expected refreshed terms");
    for (const patch of [{ policyAccepted: false }, { dataProcessingConsent: false }]) expect((await reserve(f.deps, { ...f.input, acceptedOfferId: stale.offer.offerId, ...patch })).ok).toBe(false);
    const input = { ...f.input, acceptedOfferId: stale.offer.offerId };
    expect((await reserve(f.deps, input)).ok).toBe(true);
    const [row] = await h.sql`select * from bookings where attempt_id=${f.input.attemptId}`;
    expect(row).toMatchObject({ price_minor: 60000, policy_snapshot: "Changed policy", terms_revision: 2, payment_instructions_snapshot: { methods: [{ destination: "changed@instapay" }] } });
    expect(await reserve(f.deps, { ...input, acceptedOfferId: randomUUID() })).toEqual({ ok: false, code: "booking.replayConflict" });
  });
  it("T020 retries a reference collision with a fresh whole transaction and intact instructions", async () => {
    const a = await reservationFixture(h), b = await reservationFixture(h);
    const first = await reserve(a.deps, a.input);
    if (!first.ok) throw new Error("Expected synthetic reservation");
    let calls = 0;
    const result = await reserve({ ...b.deps, reference: () => ++calls === 1 ? first.booking.reference : "TH-ZZZZZ" }, b.input);
    expect(result.ok).toBe(true); expect(calls).toBe(2);
    expect(await h.sql`select id from bookings where attempt_id=${b.input.attemptId}`).toHaveLength(1);
  });
  it("T020 failure after booking insert rolls back snapshot, slot hold and attempt identity together", async () => {
    const f = await reservationFixture(h);
    await expect(reserve({ ...f.deps, probe: async stage => { if (stage === "afterBookingWrite") throw new Error("Synthetic snapshot rollback"); } }, f.input)).rejects.toThrow("Synthetic snapshot rollback");
    expect(await h.sql`select id from bookings where attempt_id=${f.input.attemptId}`).toHaveLength(0);
    expect((await h.sql`select state from availability_slots where id=${f.slotId}`)[0].state).toBe("open");
    expect((await h.sql`select input_fingerprint from booking_attempts where id=${f.input.attemptId}`)[0].input_fingerprint).toBeNull();
    expect((await reserve(f.deps, f.input)).ok).toBe(true);
  });
});
