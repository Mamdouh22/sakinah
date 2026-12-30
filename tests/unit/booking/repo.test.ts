import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { bookings, availabilitySlots } from "@/lib/db/schema";
import { persistLifecycle, postgresFailure, reserve, readForm, readSummary } from "@/lib/booking/repo";
import { confirmedBookingEntitlement } from "@/lib/booking/access";
import { readProfessional } from "@/lib/discovery/repo";
import { deleteOpenSlot, insertClosure } from "@/lib/availability/repo";
import { cairoDay } from "@/lib/time";
import { createBookingHarness, writeBarrier, type BookingHarness } from "./harness";
import { bookingDb, reservationFixture, reservationAttempt, RESERVATION_NOW, syntheticTerms } from "./fixtures";
import { withProfessionalWriteLock } from "@/lib/availability/write-lock";
import { observeBlocked } from "./harness";
import { submitReservation } from "@/lib/booking/service";

describe.skipIf(process.env.SAKINAH_TEST_RUN_LOCAL_POSITIVE !== "1")("Stage 5 local 005 to 006 handoff", () => {
  let h: BookingHarness;
  beforeAll(async()=>{h=await createBookingHarness();});
  afterAll(async()=>{if(h){await h.close();console.info("Stage 5 handoff runSchemasCleaned=true");}});
  it("confirmed evidence and entitlement survive false visibility and billing/destructive/stale events",async()=>{
    const f=await reservationFixture(h), saved=await reserve(f.deps,f.input);
    if(!saved.ok)throw new Error("Expected synthetic booking");
    const base={bookingId:saved.booking.id,authorise:()=>true,now:()=>RESERVATION_NOW};
    expect((await persistLifecycle(f.deps.db,{...base,actor:"client",expectedVersion:1,event:{type:"receiptUpload",now:RESERVATION_NOW}})).ok).toBe(true);
    expect((await persistLifecycle(f.deps.db,{...base,actor:"professional",expectedVersion:2,event:{type:"confirmReceipt",now:RESERVATION_NOW,sessionLink:"https://meet.example.test/confirmed"}})).ok).toBe(true);
    const [before]=await h.sql`select * from bookings where id=${saved.booking.id}`;
    await h.sql`update profiles set role='client' where id=${f.professionalId}`;
    expect(await readProfessional(f.deps.db,f.professionalId)).toBeNull();
    for(const [actor,event] of [["billing",{type:"billingBlock"}],["availability",{type:"availabilityChange"}],["scheduler",{type:"expire",now:saved.booking.uploadCutoffAt}]] as const) expect((await persistLifecycle(f.deps.db,{...base,actor,event,expectedVersion:3})).ok).toBe(false);
    expect((await insertClosure(f.deps.db,{professionalId:f.professionalId,closure:{day:cairoDay(before.session_starts_at_snapshot),wholeDay:true},reason:null,now:()=>RESERVATION_NOW})).ok).toBe(false);
    const [after]=await h.sql`select * from bookings where id=${saved.booking.id}`; expect(after).toEqual(before);
    const [orm]=await f.deps.db.select().from(bookings).where(eq(bookings.id,saved.booking.id));
    expect(confirmedBookingEntitlement(orm,{capabilityHash:(f.deps.authority as {capabilityHash:string}).capabilityHash,initiatingClientAccountId:null},f.deps.authority)).toEqual({status:"confirmed",startsAt:orm.sessionStartsAtSnapshot,sessionLink:orm.sessionLink});
    const summary=await readSummary(f.deps,saved.booking.id); expect(summary).toMatchObject({ok:true,booking:{professionalType:"therapist",status:"confirmed",reference:before.reference,priceMinor:50000,policySnapshot:before.policy_snapshot,mandatoryFloorSnapshot:before.mandatory_floor_snapshot,termsRevision:1,dataConsentVersion:before.data_consent_version,uploadCutoffAt:new Date(before.upload_cutoff_at).toISOString()}});
    for(const field of ["sessionLink","clientEmail","clientMobile","notes"])expect(JSON.stringify(summary)).not.toContain(field);
  });
  it.each([false,true])("review remains held at cutoff; immutable summary/deadlines cross the 006 boundary, short=%s",async(short)=>{
    const f=await reservationFixture(h);
    if(short){
      await h.sql`update availability_slots set starts_at=${new Date(+RESERVATION_NOW+4*3600000)} where id=${f.slotId}`;
      await h.sql`update professional_accounts set accepts_short_notice=true,booking_terms_revision=2 where account_id=${f.professionalId}`;
      const form=await readForm(f.deps,f.input.attemptId,"en");if(!form.ok||!form.form)throw new Error("Expected revised offer");f.input.acceptedOfferId=form.form.offer.offerId;
    }
    const saved=await reserve(f.deps,f.input);if(!saved.ok)throw new Error("Expected synthetic booking");
    const uploaded=new Date(+RESERVATION_NOW+3600000), base={bookingId:saved.booking.id,authorise:()=>true};
    expect((await persistLifecycle(f.deps.db,{...base,actor:"client",expectedVersion:1,now:()=>uploaded,event:{type:"receiptUpload",now:uploaded}})).ok).toBe(true);
    const cutoff=saved.booking.uploadCutoffAt;
    expect((await persistLifecycle(f.deps.db,{...base,actor:"scheduler",expectedVersion:2,now:()=>cutoff,event:{type:"expire",now:cutoff}})).ok).toBe(false);
    expect(await persistLifecycle(f.deps.db,{...base,actor:"scheduler",expectedVersion:2,now:()=>cutoff,event:{type:"reviewDeadline",now:cutoff}})).toMatchObject({ok:true,bookingStatus:"review",slotState:"held",escalationDue:true,reviewDue:true});
    const [stored]=await h.sql`select * from bookings where id=${saved.booking.id}`;
    expect(stored).toMatchObject({status:"review",price_minor:50000,policy_snapshot:"Synthetic policy",policy_language:"en",terms_revision:short?2:1,hold_hours_snapshot:24,notice_class:short?"short_notice":"standard",data_consent_snapshot:syntheticTerms.consent.text,data_consent_version:syntheticTerms.consent.version});
    expect(+new Date(stored.upload_cutoff_at)-+RESERVATION_NOW).toBe(short?3*3600000:8*3600000-RESERVATION_NOW.getUTCMilliseconds());
    expect(+new Date(stored.configured_hold_expires_at)-+RESERVATION_NOW).toBe(24*3600000);
    expect(+new Date(stored.review_due_at)).toBe(short?+uploaded+3600000:+cutoff);
    expect(+new Date(stored.escalate_at)).toBe(short?+uploaded+1800000:+cutoff);
    expect((await h.sql`select state from availability_slots where id=${f.slotId}`)[0].state).toBe("held");
  });
  it("a delayed expiry cannot release a newer booking's active slot",async()=>{
    const f=await reservationFixture(h), first=await reserve(f.deps,f.input);if(!first.ok)throw new Error("Expected booking");
    const expiry={bookingId:first.booking.id,authorise:()=>true,actor:"scheduler" as const,expectedVersion:1,now:()=>first.booking.uploadCutoffAt,event:{type:"expire" as const,now:first.booking.uploadCutoffAt}};
    expect((await persistLifecycle(f.deps.db,expiry)).ok).toBe(true);
    const next=await reservationAttempt(h,f.professionalId,f.slotId), second=await reserve(next.deps,next.input);if(!second.ok)throw new Error("Expected later owner");
    const [before]=await h.sql`select * from bookings where id=${second.booking.id}`;
    expect(await persistLifecycle(f.deps.db,expiry)).toEqual({ok:false,code:"booking.stale"});
    expect((await h.sql`select * from bookings where id=${second.booking.id}`)[0]).toEqual(before);
    expect((await h.sql`select state from availability_slots where id=${f.slotId}`)[0].state).toBe("held");
  });
});

describe.skipIf(process.env.SAKINAH_TEST_RUN_LOCAL_POSITIVE !== "1")("Stage 4A local Q9 integrated action races", () => {
  let h: BookingHarness;
  beforeAll(async () => { h = await createBookingHarness(); });
  afterAll(async () => { if (h) { await h.close(); console.info("Stage 4A Q9 runSchemasCleaned=true"); } });
  it.each([false, true])("settings edit versus reservation action; booking-first=%s", async (bookingFirst) => {
    const f = await reservationFixture(h), a = await h.connection(), b = await h.connection();
    const [firstPid] = await a`select pg_backend_pid() as pid`, [secondPid] = await b`select pg_backend_pid() as pid`;
    const barrier = writeBarrier("afterRead");
    const edit = (db: ReturnType<typeof bookingDb>, pause: boolean) => withProfessionalWriteLock(db, f.professionalId, async (tx) => {
      const before = await tx.select().from(bookings).where(eq(bookings.professionalId, f.professionalId));
      if (pause) await barrier.probe("afterRead", tx);
      await tx.execute((await import("drizzle-orm")).sql`update professional_accounts set price_individual_minor=60000, policy_en='Edited policy', booking_terms_revision=2 where account_id=${f.professionalId}`);
      return before.length;
    });
    const action = (db: ReturnType<typeof bookingDb>, pause: boolean) => submitReservation({ ...f.deps, db, releaseReady: false, probe: pause ? barrier.probe : undefined }, f.input);
    const first = bookingFirst ? action(bookingDb(a), true) : edit(bookingDb(a), true);
    let second: ReturnType<typeof action> | ReturnType<typeof edit> | undefined;
    try {
      await barrier.arrived(); second = bookingFirst ? edit(bookingDb(b), false) : action(bookingDb(b), false);
      await observeBlocked(h.sql, secondPid.pid, firstPid.pid);
    } finally { barrier.release(); }
    const results = [await first, await second!], result = results[bookingFirst ? 0 : 1];
    expect(result).toMatchObject(bookingFirst ? { ok: true, booking: { priceMinor: 50000, policySnapshot: "Synthetic policy" } } : { ok: false, code: "booking.termsChanged" });
    expect(await h.sql`select id from bookings where original_slot_id=${f.slotId}`).toHaveLength(bookingFirst ? 1 : 0);
    expect((await h.sql`select state from availability_slots where id=${f.slotId}`)[0].state).toBe(bookingFirst ? "held" : "open");
  });
});

describe("Stage 2B offline repository boundaries", () => {
  it("recognises exact server constraint names through wrapped errors", () => {
    expect(postgresFailure({ cause: { code: "23505", constraint_name: "bookings_reference_key" } })).toEqual({ code: "23505", constraint: "bookings_reference_key" });
    expect(postgresFailure(new Error("unrelated"))).toEqual({});
  });
  it("invalid shared contact/notes input cannot enter SQL", async () => {
    const fixture = { attemptId: randomUUID(), sessionType: "individual" as const, acceptedOfferId: randomUUID(), contact: { name: "", mobile: "invalid", email: "invalid" }, policyAccepted: true, dataProcessingConsent: true };
    expect(await reserve({ db: {} as never, authority: { kind: "guest", capabilityHash: "synthetic" }, now: () => RESERVATION_NOW, terms: syntheticTerms }, fixture)).toEqual({ ok: false, code: "required" });
  });
});

describe.skipIf(process.env.SAKINAH_TEST_RUN_LOCAL_POSITIVE !== "1")("Stage 2B real PostgreSQL reservation persistence", () => {
  let h: BookingHarness;
  beforeAll(async () => { h = await createBookingHarness(); });
  afterAll(async () => { if (h) { await h.close(); console.info("Stage 2B repository runSchemasCleaned=true"); } });
  const rows = async (slotId: string) => h.sql`select * from bookings where original_slot_id=${slotId}`;
  const release = async (id: string, expectedVersion = 1) => persistLifecycle(bookingDb(h.sql), { bookingId: id, expectedVersion, authorise: () => true, actor: "client",
    event: { type: "cancel", policyAllowsCancellation: true }, now: () => new Date("2027-01-11T17:00:00.456Z") });

  it("creates atomic snapshots, explicit injected timestamps and an allowlisted summary; exact replay never extends", async () => {
    const f = await reservationFixture(h);
    const first = await reserve(f.deps, f.input);
    expect(first.ok).toBe(true);
    const [stored] = await rows(f.slotId);
    expect(stored).toMatchObject({ status: "awaiting", price_minor: 50000, policy_snapshot: "Synthetic policy", data_consent_version: "DRAFT-consent-1", created_at: RESERVATION_NOW, updated_at: RESERVATION_NOW });
    expect(first.ok && first.booking).not.toHaveProperty("notes");
    expect(first.ok && first.booking).not.toHaveProperty("clientEmail");
    expect((await h.sql`select updated_at, state from availability_slots where id=${f.slotId}`)[0]).toEqual({ state: "held", updated_at: RESERVATION_NOW });
    expect((await h.sql`select updated_at from booking_attempts where id=${f.input.attemptId}`)[0].updated_at).toEqual(RESERVATION_NOW);
    expect((await h.sql`select now() as current`)[0].current).not.toEqual(RESERVATION_NOW);
    expect(await reserve({ ...f.deps, now: () => new Date("2028-01-01Z") }, f.input)).toEqual(first);
    expect(await reserve(f.deps, { ...f.input, notes: "changed" })).toEqual({ ok: false, code: "booking.replayConflict" });
    expect(await rows(f.slotId)).toHaveLength(1);
  });

  it("reserve -> terminal release -> delete -> exact retry retains reference/cutoff/state without live slot", async () => {
    const f = await reservationFixture(h);
    const first = await reserve(f.deps, f.input);
    if (!first.ok) throw new Error("expected reservation");
    expect((await release(first.booking.id)).ok).toBe(true);
    expect(await deleteOpenSlot(f.deps.db, { slotId: f.slotId, professionalId: f.professionalId })).toBe(true);
    expect(await reserve(f.deps, f.input)).toEqual({ ok: true, booking: { ...first.booking, status: "cancelled" } });
    expect((await rows(f.slotId))[0]).toMatchObject({ slot_id: null, original_slot_id: f.slotId, updated_at: new Date("2027-01-11T17:00:00.456Z"), version: 2 });
    expect(await reserve(f.deps, { ...f.input, contact: { ...f.input.contact, email: "other@example.test" } })).toEqual({ ok: false, code: "booking.replayConflict" });
    expect(await reserve({ ...f.deps, authority: { kind: "guest", capabilityHash: "foreign" } }, f.input)).toEqual({ ok: false, code: "booking.authority" });
    expect((await release(first.booking.id)).ok).toBe(false);
  });

  it("expired replay never reopens; stale expiry cannot release a later active owner", async () => {
    const f = await reservationFixture(h);
    const result = await reserve(f.deps, f.input);
    if (!result.ok) throw new Error("expected reservation");
    const expiry = { bookingId: result.booking.id, expectedVersion: 1, authorise: () => true, actor: "scheduler" as const,
      event: { type: "expire" as const, now: result.booking.uploadCutoffAt }, now: () => result.booking.uploadCutoffAt };
    expect((await persistLifecycle(f.deps.db, expiry)).ok).toBe(true);
    expect(await reserve(f.deps, f.input)).toEqual({ ok: true, booking: { ...result.booking, status: "expired" } });
    const newer = await reservationAttempt(h, f.professionalId, f.slotId);
    expect((await reserve(newer.deps, newer.input)).ok).toBe(true);
    expect(await persistLifecycle(f.deps.db, expiry)).toEqual({ ok: false, code: "booking.stale" });
    expect((await h.sql`select state from availability_slots where id=${f.slotId}`)[0].state).toBe("held");
  });

  it("forged caller/attempt, mismatched professional, missing slot and hidden professional create no hold", async () => {
    const f = await reservationFixture(h), other = await reservationFixture(h);
    expect((await reserve({ ...f.deps, authority: { kind: "client", accountId: f.professionalId, verified: true } }, f.input)).ok).toBe(false);
    expect((await reserve(f.deps, { ...f.input, attemptId: other.input.attemptId })).ok).toBe(false);
    await h.sql`update booking_attempts set professional_id=${other.professionalId} where id=${f.input.attemptId}`;
    expect((await reserve(f.deps, f.input)).ok).toBe(false);
    await h.sql`update booking_attempts set professional_id=${f.professionalId} where id=${f.input.attemptId}`;
    await h.sql`update profiles set role='client' where id=${f.professionalId}`;
    expect(await reserve(f.deps, f.input)).toEqual({ ok: false, code: "booking.unavailable" });
    await h.sql`delete from availability_slots where id=${f.slotId}`;
    expect((await reserve(f.deps, f.input)).ok).toBe(false);
    expect(await rows(f.slotId)).toHaveLength(0);
  });

  it.each(["price", "policy", "consent", "floor", "type", "locale"])("%s changes refresh immutable evidence without a hold", async (change) => {
    const f = await reservationFixture(h);
    if (change === "price") await h.sql`update professional_accounts set price_individual_minor=60000, booking_terms_revision=2 where account_id=${f.professionalId}`;
    if (change === "policy") await h.sql`update professional_accounts set policy_en='New synthetic policy', booking_terms_revision=2 where account_id=${f.professionalId}`;
    if (change === "locale") {
      await h.sql`update professional_accounts set policy_ar='Synthetic Arabic fixture', booking_terms_revision=2 where account_id=${f.professionalId}`;
      await h.sql`update booking_attempts set locale='ar' where id=${f.input.attemptId}`;
    }
    const deps = { ...f.deps, terms: { ...syntheticTerms,
      ...(change === "consent" ? { consent: { ...syntheticTerms.consent, version: "DRAFT-2" } } : {}),
      ...(change === "floor" ? { mandatoryFloor: { text: "Changed floor", version: "floor-2" } } : {}) } };
    const result = await reserve(deps, change === "type" ? { ...f.input, sessionType: "couple" } : f.input);
    expect(result).toMatchObject({ ok: false, code: "booking.termsChanged" });
    const [attempt] = await h.sql`select offers, current_offer_id, input_fingerprint, updated_at from booking_attempts where id=${f.input.attemptId}`;
    expect(attempt.offers[f.offer.offerId]).toEqual(f.offer);
    expect(attempt.current_offer_id).not.toBe(f.offer.offerId);
    expect(attempt.input_fingerprint).toBeNull();
    expect(attempt.updated_at).toEqual(RESERVATION_NOW);
    expect(await rows(f.slotId)).toHaveLength(0);
  });

  it.each(["missing", "draft", "policyRequired", "consentRequired"])("%s settings/acceptance refusal leaves no hold", async (kind) => {
    const f = await reservationFixture(h);
    if (kind === "missing") await h.sql`update professional_accounts set price_couple_minor=null, booking_terms_revision=2 where account_id=${f.professionalId}`;
    const result = await reserve(kind === "draft" ? { ...f.deps, terms: { ...syntheticTerms, production: true } } : f.deps,
      { ...f.input, policyAccepted: kind !== "policyRequired", dataProcessingConsent: kind !== "consentRequired" });
    expect(result.ok).toBe(false);
    expect(await rows(f.slotId)).toHaveLength(0);
    expect((await h.sql`select state from availability_slots where id=${f.slotId}`)[0].state).toBe("open");
  });

  it("retries only named reference collisions; unrelated SQL errors roll back and propagate", async () => {
    const first = await reservationFixture(h), second = await reservationFixture(h);
    expect((await reserve({ ...first.deps, reference: () => "TH-AAAAA" }, first.input)).ok).toBe(true);
    let calls = 0;
    expect((await reserve({ ...second.deps, reference: () => ++calls === 1 ? "TH-AAAAA" : "TH-BBBBB" }, second.input)).ok).toBe(true);
    expect(calls).toBe(2);
    const bad = await reservationFixture(h);
    await expect(reserve({ ...bad.deps, reference: () => "invalid" }, bad.input)).rejects.toMatchObject({ cause: { code: "23514" } });
    expect(await rows(bad.slotId)).toHaveLength(0);
  });

  it.each(["afterBookingWrite", "afterSlotWrite", "afterAttemptWrite"] as const)("rollback at %s leaves no orphan and same-attempt retry works", async (stage) => {
    const f = await reservationFixture(h);
    await expect(reserve({ ...f.deps, probe: async (at) => { if (at === stage) throw new Error("Synthetic rollback"); } }, f.input)).rejects.toThrow("Synthetic rollback");
    expect(await rows(f.slotId)).toHaveLength(0);
    expect((await h.sql`select state from availability_slots where id=${f.slotId}`)[0].state).toBe("open");
    expect((await h.sql`select input_fingerprint from booking_attempts where id=${f.input.attemptId}`)[0].input_fingerprint).toBeNull();
    expect((await reserve(f.deps, f.input)).ok).toBe(true);
  });

  it("contention timeout is retryable; exact retry succeeds after lock release", async () => {
    const f = await reservationFixture(h), writer = await h.connection();
    await writer`set lock_timeout='100ms'`;
    const barrier = writeBarrier("afterLock");
    const holding = reserve({ ...f.deps, probe: barrier.probe }, f.input);
    try {
      await barrier.arrived();
      expect(await reserve({ ...f.deps, db: bookingDb(writer) }, f.input)).toEqual({ ok: false, code: "booking.retryable" });
    } finally { barrier.release(); }
    const result = await holding;
    expect(await reserve(f.deps, f.input)).toEqual(result);
  });

  it.each([false, true])("Q9 settings race; booking-first=%s", async (bookingFirst) => {
    const f = await reservationFixture(h), a = await h.connection(), b = await h.connection();
    const [firstPid] = await a`select pg_backend_pid() as pid`, [secondPid] = await b`select pg_backend_pid() as pid`;
    const barrier = writeBarrier("afterRead");
    const edit = (db: ReturnType<typeof bookingDb>, pause: boolean) => withProfessionalWriteLock(db, f.professionalId, async (tx) => {
      const before = await tx.select().from(bookings).where(eq(bookings.professionalId, f.professionalId));
      if (pause) await barrier.probe("afterRead", tx);
      await tx.execute((await import("drizzle-orm")).sql`update professional_accounts set price_individual_minor=60000, policy_en='Edited policy', booking_terms_revision=2 where account_id=${f.professionalId}`);
      return before.length;
    });
    const first = bookingFirst ? reserve({ ...f.deps, db: bookingDb(a), probe: barrier.probe }, f.input) : edit(bookingDb(a), true);
    let second: ReturnType<typeof reserve> | ReturnType<typeof edit> | undefined;
    try {
      await barrier.arrived();
      second = bookingFirst ? edit(bookingDb(b), false) : reserve({ ...f.deps, db: bookingDb(b) }, f.input);
      await observeBlocked(h.sql, secondPid.pid, firstPid.pid);
    } finally { barrier.release(); }
    const results = [await first, await second!];
    const reservation = results[bookingFirst ? 0 : 1];
    expect(reservation).toMatchObject(bookingFirst ? { ok: true } : { ok: false, code: "booking.termsChanged" });
    const stored = await rows(f.slotId);
    expect(stored).toHaveLength(bookingFirst ? 1 : 0);
    if (bookingFirst) expect(stored[0]).toMatchObject({ price_minor: 50000, policy_snapshot: "Synthetic policy", terms_revision: 1 });
  });

  it.each(["afterBookingWrite", "afterSlotWrite"] as const)("lifecycle rollback at %s preserves both rows and snapshots", async (stage) => {
    const f = await reservationFixture(h), created = await reserve(f.deps, f.input);
    if (!created.ok) throw new Error("expected reservation");
    const before = await rows(f.slotId);
    await expect(persistLifecycle(f.deps.db, { bookingId: created.booking.id, expectedVersion: 1, actor: "client", authorise: () => true,
      event: { type: "cancel", policyAllowsCancellation: true }, now: () => RESERVATION_NOW,
      probe: async (at) => { if (at === stage) throw new Error("Synthetic rollback"); } })).rejects.toThrow("Synthetic rollback");
    expect(await rows(f.slotId)).toEqual(before);
    expect((await h.sql`select state from availability_slots where id=${f.slotId}`)[0].state).toBe("held");
  });

  it("shared persistence protects pending review and confirmed sessions, version and authorisation", async () => {
    const f = await reservationFixture(h), created = await reserve(f.deps, f.input);
    if (!created.ok) throw new Error("expected reservation");
    const base = { bookingId: created.booking.id, expectedVersion: 1, authorise: () => true, actor: "client" as const, now: () => RESERVATION_NOW };
    expect((await persistLifecycle(f.deps.db, { ...base, authorise: () => false, event: { type: "receiptUpload", now: RESERVATION_NOW } })).ok).toBe(false);
    expect((await persistLifecycle(f.deps.db, { ...base, expectedVersion: 0, event: { type: "receiptUpload", now: RESERVATION_NOW } })).ok).toBe(false);
    expect((await persistLifecycle(f.deps.db, { ...base, event: { type: "receiptUpload", now: RESERVATION_NOW } })).ok).toBe(true);
    expect((await persistLifecycle(f.deps.db, { ...base, expectedVersion: 2, actor: "scheduler", now: () => created.booking.uploadCutoffAt, event: { type: "expire", now: created.booking.uploadCutoffAt } })).ok).toBe(false);
    expect((await persistLifecycle(f.deps.db, { ...base, expectedVersion: 2, actor: "professional", event: { type: "confirmReceipt", now: RESERVATION_NOW, sessionLink: "https://meet.example.test/session" } })).ok).toBe(true);
    const before = await rows(f.slotId);
    for (const type of ["billingBlock", "availabilityChange"] as const) expect((await persistLifecycle(f.deps.db, { ...base, expectedVersion: 3, event: { type } })).ok).toBe(false);
    expect(await rows(f.slotId)).toEqual(before);
    expect((await f.deps.db.select().from(availabilitySlots).where(eq(availabilitySlots.id, f.slotId)))[0].state).toBe("confirmed");
    expect((await f.deps.db.select().from(bookings).where(eq(bookings.id, created.booking.id)))[0].sessionLink).toBe("https://meet.example.test/session");
  });

  it("004 SQL candidate lookback preserves the 120-minute protected slot boundary and half-open adjacency", async () => {
    const f = await reservationFixture(h);
    await h.sql`update availability_slots set duration_minutes=120, state='held' where id=${f.slotId}`;
    const end = new Date("2027-01-12T14:00Z");
    const result = await insertClosure(f.deps.db, { professionalId: f.professionalId, reason: null, now: () => RESERVATION_NOW,
      closure: { day: cairoDay(end), wholeDay: false, startsAt: new Date(+end - 60_000), endsAt: new Date(+end + 60_000) } });
    expect(result).toMatchObject({ ok: false, code: "closure.bookedSlots", slots: [{ id: f.slotId }] });
    expect((await insertClosure(f.deps.db, { professionalId: f.professionalId, reason: null, now: () => RESERVATION_NOW,
      closure: { day: cairoDay(end), wholeDay: false, startsAt: end, endsAt: new Date(+end + 60_000) } })).ok).toBe(true);
  });
});
