import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { reservationForm, reservationSummary, startReservation, submitReservation, type BookingDeps } from "@/lib/booking/service";
import { createBookingHarness, type BookingHarness } from "./harness";
import { reservationFixture, RESERVATION_NOW, syntheticTerms } from "./fixtures";
import { verifyRunStandIns } from "../../e2e/support/accounts";

const withGate = (deps: Parameters<typeof submitReservation>[0] | Omit<BookingDeps, "releaseReady">): BookingDeps => ({ ...deps, releaseReady: false });
describe("Stage 4A offline action boundaries", () => {
  const deps: BookingDeps = { db: {} as never, authority: { kind: "guest", capabilityHash: "synthetic" }, now: () => RESERVATION_NOW, terms: syntheticTerms, releaseReady: false };
  const input = { attemptId: randomUUID(), acceptedOfferId: randomUUID(), sessionType: "individual" as const, contact: { name: "Synthetic Client", mobile: "01012345678", email: "client@example.test" }, policyAccepted: true, dataProcessingConsent: true };
  it("refuses both independent acceptances and invalid contact/notes before SQL", async () => {
    for (const field of ["policyAccepted", "dataProcessingConsent"] as const) expect(await submitReservation(deps, { ...input, [field]: false })).toMatchObject({ ok: false, code: "invalid", fieldErrors: { [field]: expect.any(String) } });
    for (const field of ["name", "mobile", "email"] as const) for (const value of ["", "invalid"]) expect(await submitReservation(deps, { ...input, contact: { ...input.contact, [field]: value } })).toMatchObject({ ok: false, code: "invalid", fieldErrors: { [field]: expect.any(String) } });
    expect(await submitReservation(deps, { ...input, notes: "x".repeat(501) })).toMatchObject({ ok: false, code: "invalid", fieldErrors: { notes: "booking.notesTooLong" } });
  });
  it("keeps production disabled even with approved consent until 006 is ready", async () => {
    const production = { ...deps, terms: { ...syntheticTerms, production: true, consent: { ...syntheticTerms.consent, approved: true } } };
    expect(await submitReservation(production, input)).toEqual({ ok: false, code: "booking.settingsMissing" });
    expect(await startReservation(production, { slotId: randomUUID(), locale: "en", sessionType: "individual", capabilityHash: "synthetic" })).toEqual({ ok: false, code: "booking.settingsMissing" });
  });
  it("malformed identifiers, contact and DTO values fail generically without SQL", async () => {
    expect(await submitReservation(deps, { ...input, attemptId: "bad" })).toEqual({ ok: false, code: "booking.authority" });
    expect(await reservationForm(deps, "bad", "en")).toEqual({ ok: false, code: "booking.authority" });
    expect(await reservationSummary(deps, "bad")).toEqual({ ok: false, code: "booking.authority" });
  });
  it("cleanup verifies exact run stand-ins without deleting immutable booking evidence", async () => {
    const id = randomUUID(), calls: string[] = [];
    const sql = { unsafe: async (query: string, params: unknown[]) => { calls.push(query); expect(params).toEqual([[id]]); return [{ id }]; } };
    expect(await verifyRunStandIns(sql as never, "sakinah_auth_0123456789abcdef", [id])).toBe(1);
    expect(calls).toEqual(['select id from "sakinah_auth_0123456789abcdef"."users" where id = any($1::uuid[])']);
    await expect(verifyRunStandIns(sql as never, "public", [id])).rejects.toThrow("invalid stand-in scope");
    await expect(verifyRunStandIns({ unsafe: async () => [{ id: randomUUID() }] } as never, "sakinah_auth_0123456789abcdef", [id])).rejects.toThrow("exact local Auth stand-in set");
    expect(calls).toHaveLength(1);
  });
});

describe.skipIf(process.env.SAKINAH_TEST_RUN_LOCAL_POSITIVE !== "1")("Stage 4A local integrated actions", () => {
  let h: BookingHarness;
  beforeAll(async () => { h = await createBookingHarness(); });
  afterAll(async () => { if (h) { await h.close(); console.info("Stage 4A actions runSchemasCleaned=true"); } });
  async function fresh() {
    const f = await reservationFixture(h), deps = withGate(f.deps);
    const started = await startReservation(deps, { slotId: f.slotId, sessionType: "individual", locale: "en", capabilityHash: deps.authority.kind === "guest" ? deps.authority.capabilityHash + "new" : "new" });
    // Existing fixture attempt intentionally remains independent; browser-facing creation holds nothing.
    expect(started.ok).toBe(true);
    expect((await h.sql`select state from availability_slots where id=${f.slotId}`)[0].state).toBe("open");
    return { ...f, deps };
  }
  async function noHold(slotId: string) {
    expect(await h.sql`select id from bookings where original_slot_id=${slotId}`).toHaveLength(0);
    expect((await h.sql`select state from availability_slots where id=${slotId}`)[0].state).toBe("open");
  }
  it("rejects each invalid field and independent tick with no hold; accepts 500 notes", async () => {
    const f = await fresh();
    for (const field of ["name", "email", "mobile"] as const) for (const value of ["", "invalid"]) {
      expect((await submitReservation(f.deps, { ...f.input, contact: { ...f.input.contact, [field]: value } })).ok).toBe(false); await noHold(f.slotId);
    }
    for (const field of ["policyAccepted", "dataProcessingConsent"] as const) { expect((await submitReservation(f.deps, { ...f.input, [field]: false })).ok).toBe(false); await noHold(f.slotId); }
    expect((await submitReservation(f.deps, { ...f.input, notes: "x".repeat(501) })).ok).toBe(false); await noHold(f.slotId);
    expect((await submitReservation(f.deps, { ...f.input, notes: "x".repeat(500) })).ok).toBe(true);
  });
  it("denies foreign attempt/form/summary and omits private notes, contacts and secrets", async () => {
    const f = await fresh(), foreign = { ...f.deps, authority: { kind: "guest" as const, capabilityHash: "foreign" } };
    expect(await reservationForm(foreign, f.input.attemptId, "en")).toEqual({ ok: false, code: "booking.authority" });
    expect(await submitReservation(foreign, f.input)).toEqual({ ok: false, code: "booking.authority" });
    const first = await submitReservation(f.deps, { ...f.input, ...{ priceMinor: 1, clientAccountId: f.professionalId, professionalId: randomUUID() } }); if (!first.ok) throw new Error("Expected success");
    expect(first.booking.priceMinor).toBe(50000);
    expect((await h.sql`select client_account_id, professional_id from bookings where id=${first.booking.id}`)[0]).toEqual({ client_account_id: null, professional_id: f.professionalId });
    expect(await reservationSummary(foreign, first.booking.id)).toEqual({ ok: false, code: "booking.authority" });
    const result = await reservationSummary(f.deps, first.booking.id);
    expect(result.ok).toBe(true);
    const text = JSON.stringify(result);
    for (const value of [f.input.contact.email, f.input.contact.mobile, f.input.notes!, "capabilityHash", "notes", "sessionLink"]) expect(text).not.toContain(value);
    expect(await submitReservation(f.deps, f.input)).toEqual(first);
    expect(await submitReservation(f.deps, { ...f.input, notes: "different" })).toEqual({ ok: false, code: "booking.replayConflict" });
  });
  it("prefills only the initiating client's own account and never guest matching contacts", async () => {
    const f = await fresh();
    const guest = await reservationForm(f.deps, f.input.attemptId, "en");
    expect(guest.ok && guest.form?.prefill).toEqual({ name: "", email: "", mobile: "" });
    await h.sql`update profiles set role='client' where id=${f.professionalId}`;
    const other = await reservationFixture(h);
    const deps = { ...f.deps, authority: { kind: "client" as const, accountId: f.professionalId, verified: true as const } };
    const started = await startReservation(deps, { slotId: other.slotId, sessionType: "individual", locale: "en", capabilityHash: randomUUID() });
    if (!started.ok) throw new Error("Expected attempt");
    const form = await reservationForm(deps, started.attemptId, "en");
    expect(form.ok && form.form?.prefill.email).toBe(`${f.professionalId}@example.test`);
    expect(await reservationForm(f.deps, started.attemptId, "en")).toEqual({ ok: false, code: "booking.authority" });
    if (!form.ok || !form.form) throw new Error("Expected form");
    const result = await submitReservation(deps, { ...f.input, attemptId: started.attemptId, acceptedOfferId: form.form.offer.offerId });
    if (!result.ok) throw new Error("Expected booking");
    expect((await h.sql`select client_account_id from bookings where id=${result.booking.id}`)[0].client_account_id).toBe(f.professionalId);
    expect((await reservationSummary(deps, result.booking.id)).ok).toBe(true);
  });
  it("missing settings, unapproved production consent, stale slots and typed contention refuse", async () => {
    const f = await fresh();
    expect(await submitReservation({ ...f.deps, releaseReady: true, terms: { ...syntheticTerms, production: true } }, f.input)).toEqual({ ok: false, code: "booking.settingsMissing" });
    await h.sql`update professional_accounts set price_couple_minor=null, booking_terms_revision=2 where account_id=${f.professionalId}`;
    expect(await submitReservation(f.deps, f.input)).toEqual({ ok: false, code: "booking.settingsMissing" }); await noHold(f.slotId);
    const stale = await fresh(); await h.sql`delete from availability_slots where id=${stale.slotId}`;
    expect(await reservationForm(stale.deps, stale.input.attemptId, "en")).toEqual({ ok: false, code: "booking.unavailable" });
    const contended = await fresh();
    expect(await submitReservation({ ...contended.deps, probe: async () => { throw { code: "55P03" }; } }, contended.input)).toEqual({ ok: false, code: "booking.retryable" });
    await noHold(contended.slotId);
  });
  it("repeated price/policy edits require newly identified acceptance; replay preserves snapshots", async () => {
    const f = await fresh(); let input = f.input;
    for (const revision of [2, 3]) {
      await h.sql`update professional_accounts set price_individual_minor=${50000 + revision * 1000}, policy_en=${`Policy ${revision}`}, booking_terms_revision=${revision} where account_id=${f.professionalId}`;
      const changed = await submitReservation(f.deps, input);
      expect(changed).toMatchObject({ ok: false, code: "booking.termsChanged" }); await noHold(f.slotId);
      if (changed.ok || !("offer" in changed) || !changed.offer) throw new Error("Expected refresh");
      input = { ...input, acceptedOfferId: changed.offer.offerId };
    }
    const result = await submitReservation(f.deps, input); if (!result.ok) throw new Error("Expected booking");
    await h.sql`update professional_accounts set price_individual_minor=70000, booking_terms_revision=4 where account_id=${f.professionalId}`;
    expect(await submitReservation(f.deps, input)).toEqual(result);
    expect(result.booking.priceMinor).toBe(53000); expect(result.booking.policySnapshot).toBe("Policy 3");
  });
  it.each(["locale", "floor", "consent", "type"])("delayed old offer after %s refresh cannot accept replacement or hold", async (change) => {
    const f = await fresh();
    const deps = { ...f.deps, terms: { ...syntheticTerms,
      ...(change === "floor" ? { mandatoryFloor: { text: "New floor", version: "floor-2" } } : {}),
      ...(change === "consent" ? { consent: { ...syntheticTerms.consent, version: "consent-2" } } : {}),
      ...(change === "locale" ? { consent: { ...syntheticTerms.consent, language: "ar" as const, text: "Changed localized consent" } } : {}) } };
    const refreshed = await reservationForm(deps, f.input.attemptId, change === "locale" ? "ar" : "en", change === "type" ? "couple" : undefined);
    if (!refreshed.ok || !refreshed.form) throw new Error("Expected form");
    expect(refreshed.form.offer.offerId).not.toBe(f.offer.offerId);
    const delayed = await submitReservation(deps, { ...f.input, sessionType: refreshed.form.offer.sessionType });
    expect(delayed).toMatchObject({ ok: false, code: "booking.termsChanged" }); await noHold(f.slotId);
    const [stored] = await h.sql`select offers from booking_attempts where id=${f.input.attemptId}`;
    expect(stored.offers[f.offer.offerId]).toEqual(f.offer);
    expect(refreshed.form.offer.professionalRevision).toBe(1);
  });
});
