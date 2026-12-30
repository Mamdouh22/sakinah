import { describe, expect, it } from "vitest";
import { decideLifecycle, type BookingLike, type LifecycleInput } from "@/lib/booking/lifecycle";
import { createBookingOffer } from "@/lib/booking/terms";
import type { EligibilityInput } from "@/lib/booking/eligibility";

const start = new Date("2027-01-12T12:00:00.000Z");
const created = new Date("2027-01-11T16:00:00.000Z");
const cutoff = new Date("2027-01-12T00:00:00.000Z");
const offerInput = {
  settings: { priceIndividualMinor: 50_000, priceCoupleMinor: 90_000, holdHours: 24, policyAr: null, policyEn: "Authored policy", revision: 1 },
  locale: "en" as const,
  sessionType: "individual" as const,
  mandatoryFloor: { text: "Synthetic source-defined floor fixture", version: "floor-1" },
  consent: { text: "Synthetic DRAFT consent fixture", version: "consent-1", language: "en" as const, approved: false },
  production: false,
};
const currentOffer = createBookingOffer(offerInput, "00000000-0000-4000-8000-000000000001");
if (!currentOffer.ok) throw new Error("expected test offer");
const eligibility: EligibilityInput = {
  professional: { id: "pro-1", role: "professional", acceptsShortNotice: true },
  slot: { id: "slot-1", professionalId: "pro-1", startsAt: start, durationMinutes: 60, state: "open" },
  now: created,
  weekdaysOff: [], closures: [], otherSlots: [],
};
const booking: BookingLike = {
  id: "booking-1", slotId: "slot-1", status: "awaiting", version: 7, noticeClass: "standard",
  uploadCutoffAt: cutoff, standardReviewDeadlineAt: cutoff, sessionStartsAtSnapshot: start,
  receiptUploadedAt: null, reviewDueAt: null, escalateAt: null, sessionLink: null,
  priceMinor: 50_000, policySnapshot: "Immutable accepted policy", policyLanguage: "en",
  mandatoryFloorSnapshot: "Immutable floor snapshot", termsRevision: 1,
  dataConsentSnapshot: "DRAFT synthetic consent fixture", dataConsentVersion: "consent-1", dataConsentLanguage: "en", holdHoursSnapshot: 24,
};
const input = (overrides: Partial<LifecycleInput> = {}): LifecycleInput => ({
  booking, slot: { id: "slot-1", state: "held" }, activeOwnerBookingId: booking.id, expectedVersion: booking.version,
  actor: "scheduler", authorised: true, event: { type: "expire", now: cutoff }, ...overrides,
});

describe("shared booking lifecycle", () => {
  it("Stage 5 preserves confirmed time/status/link against billing/availability and stale expiry inputs", () => {
    const confirmed = { ...booking, status:"confirmed" as const, sessionLink:"https://meet.example.test/confirmed" }, before = structuredClone(confirmed);
    for (const event of [{type:"billingBlock"},{type:"availabilityChange"},{type:"expire",now:cutoff}] as const) {
      expect(decideLifecycle(input({ booking:confirmed,slot:{id:booking.slotId,state:"confirmed"},actor:event.type === "expire" ? "scheduler" : event.type === "billingBlock" ? "billing" : "availability",event })).ok).toBe(false);
      expect(confirmed).toEqual(before);
    }
    expect(decideLifecycle(input({activeOwnerBookingId:"later-owner"}))).toEqual({ok:false,code:"booking.stale"});
    const pending = {...booking,status:"review" as const,reviewDueAt:cutoff,escalateAt:cutoff};
    expect(decideLifecycle(input({booking:pending,event:{type:"reviewDeadline",now:cutoff}}))).toMatchObject({ok:true,bookingStatus:"review",slotState:"held",escalationDue:true});
    expect(decideLifecycle(input({event:{type:"expire",now:"2027-01-12T00:00:00" as never}})).ok).toBe(false);
  });
  it("pairs reservation and confirmation states and requires current authority and a valid HTTPS link", () => {
    const reservation = decideLifecycle(input({
      booking: null, slot: { id: "slot-1", state: "open" }, activeOwnerBookingId: null, expectedVersion: null,
      actor: "client", event: { type: "reserve", eligibility, offers: { [currentOffer.offer.offerId]: currentOffer.offer }, acceptedOfferId: currentOffer.offer.offerId,
        currentOffer: currentOffer.offer, sessionType: "individual", policyAccepted: true, dataProcessingConsent: true },
    }));
    expect(reservation).toMatchObject({ ok: true, bookingStatus: "awaiting", slotState: "held" });
    const reserve = (overrides: Partial<LifecycleInput> = {}, eventOverrides: Record<string, unknown> = {}) => decideLifecycle(input({
      booking: null, slot: { id: "slot-1", state: "open" }, activeOwnerBookingId: null, expectedVersion: null,
      actor: "client", ...overrides,
      event: { type: "reserve", eligibility, offers: { [currentOffer.offer.offerId]: currentOffer.offer }, acceptedOfferId: currentOffer.offer.offerId,
        currentOffer: currentOffer.offer, sessionType: "individual", policyAccepted: true, dataProcessingConsent: true, ...eventOverrides } as LifecycleInput["event"],
    }));
    expect(reserve({}, { currentOffer: { ...currentOffer.offer, priceMinor: 60_000 } })).toEqual({ ok: false, code: "booking.termsChanged" });
    expect(reserve({}, { policyAccepted: false })).toEqual({ ok: false, code: "booking.policyRequired" });
    expect(reserve({}, { dataProcessingConsent: false })).toEqual({ ok: false, code: "booking.consentRequired" });
    expect(decideLifecycle(input({ booking: { ...booking, status: "review" }, actor: "professional", event: { type: "confirmReceipt", now: new Date("2027-01-11T20:00:00Z"), sessionLink: "https://meet.example/session" } }))).toMatchObject({ ok: true, bookingStatus: "confirmed", slotState: "confirmed" });
    expect(decideLifecycle(input({ actor: "professional", event: { type: "confirmReceipt", now: new Date("2027-01-11T20:00:00Z"), sessionLink: "http://meet.example/session" } })).ok).toBe(false);
    expect(decideLifecycle(input({ authorised: false, event: { type: "expire", now: cutoff } }))).toEqual({ ok: false, code: "booking.authority" });
  });

  it("stamps upload review/escalation deadlines and rejection/reupload keeps the original cutoff", () => {
    const shortBooking = { ...booking, noticeClass: "short_notice" as const, uploadCutoffAt: new Date("2027-01-11T17:00:00Z"), standardReviewDeadlineAt: null, sessionStartsAtSnapshot: new Date("2027-01-11T18:00:00Z") };
    const uploadedAt = new Date("2027-01-11T16:00:00Z");
    const upload = decideLifecycle(input({ booking: shortBooking, actor: "client", event: { type: "receiptUpload", now: uploadedAt } }));
    expect(upload).toMatchObject({ ok: true, bookingStatus: "review", slotState: "held" });
    expect(upload.ok && upload.bookingPatch).toEqual({ receiptUploadedAt: uploadedAt, reviewDueAt: new Date("2027-01-11T17:00:00Z"), escalateAt: new Date("2027-01-11T16:30:00Z") });
    const reviewing = { ...shortBooking, status: "review" as const, receiptUploadedAt: uploadedAt, reviewDueAt: new Date("2027-01-11T17:00:00Z"), escalateAt: new Date("2027-01-11T16:30:00Z") };
    expect(decideLifecycle(input({ booking: reviewing, actor: "scheduler", event: { type: "reviewDeadline", now: reviewing.escalateAt! } }))).toMatchObject({ ok: true, escalationDue: true, reviewDue: false, slotState: "held" });
    expect(decideLifecycle(input({ booking: reviewing, actor: "scheduler", event: { type: "reviewDeadline", now: reviewing.reviewDueAt! } }))).toMatchObject({ ok: true, escalationDue: true, reviewDue: true, slotState: "held" });
    const rejected = decideLifecycle(input({ booking: reviewing, actor: "professional", event: { type: "rejectReceipt", reasonValid: true } }));
    expect(rejected).toMatchObject({ ok: true, bookingStatus: "rejected", slotState: "held" });
    expect(reviewing.uploadCutoffAt).toEqual(shortBooking.uploadCutoffAt);
    const reupload = decideLifecycle(input({ booking: { ...reviewing, status: "rejected" }, actor: "client", event: { type: "receiptUpload", now: new Date("2027-01-11T16:15:00Z") } }));
    expect(reupload).toMatchObject({ ok: true, bookingStatus: "review", slotState: "held" });
    expect(reupload.ok && reupload.bookingPatch.uploadCutoffAt).toBeUndefined();
  });

  it("releases only the matching stale-safe awaiting owner and refuses review expiry", () => {
    expect(decideLifecycle(input({ event: { type: "expire", now: new Date(cutoff.getTime() - 1) } })).ok).toBe(false);
    expect(decideLifecycle(input({ expectedVersion: booking.version - 1 }))).toEqual({ ok: false, code: "booking.stale" });
    expect(decideLifecycle(input({ activeOwnerBookingId: "new-owner" }))).toEqual({ ok: false, code: "booking.stale" });
    expect(decideLifecycle(input({ event: { type: "expire", now: cutoff } }))).toMatchObject({ ok: true, bookingStatus: "expired", slotState: "open" });
    const pending = { ...booking, status: "review" as const, reviewDueAt: cutoff, escalateAt: cutoff };
    expect(decideLifecycle(input({ booking: pending, event: { type: "expire", now: cutoff } })).ok).toBe(false);
  });

  it("never lets availability or billing transitions alter a held or confirmed session", () => {
    for (const state of ["held", "confirmed"] as const) {
      for (const event of [{ type: "availabilityChange" as const }, { type: "billingBlock" as const }]) {
        const result = decideLifecycle(input({ booking: { ...booking, status: state === "confirmed" ? "confirmed" : "awaiting" }, slot: { id: "slot-1", state }, event }));
        expect(result.ok).toBe(false);
      }
    }
    const confirmed = { ...booking, status: "confirmed" as const, sessionLink: "https://meet.example/private-session" };
    const staleExpiry = decideLifecycle(input({ booking: confirmed, slot: { id: "slot-1", state: "confirmed" }, actor: "scheduler", event: { type: "expire", now: new Date("2027-01-12T01:00:00Z") } }));
    expect(staleExpiry).toEqual({ ok: false, code: "booking.unavailable" });
    expect(confirmed.sessionLink).toBe("https://meet.example/private-session");
    expect(decideLifecycle(input({ event: { type: "expire", now: new Date(Number.NaN) } })).ok).toBe(false);
  });

  it("requires explicit policy authority for cancellation and never mutates accepted snapshots", () => {
    const result = decideLifecycle(input({ actor: "client", event: { type: "cancel", policyAllowsCancellation: true } }));
    expect(result).toMatchObject({ ok: true, bookingStatus: "cancelled", slotState: "open" });
    expect(booking).toEqual({
      id: "booking-1", slotId: "slot-1", status: "awaiting", version: 7, noticeClass: "standard",
      uploadCutoffAt: cutoff, standardReviewDeadlineAt: cutoff, sessionStartsAtSnapshot: start,
      receiptUploadedAt: null, reviewDueAt: null, escalateAt: null, sessionLink: null,
      priceMinor: 50_000, policySnapshot: "Immutable accepted policy", policyLanguage: "en",
      mandatoryFloorSnapshot: "Immutable floor snapshot", termsRevision: 1,
      dataConsentSnapshot: "DRAFT synthetic consent fixture", dataConsentVersion: "consent-1", dataConsentLanguage: "en", holdHoursSnapshot: 24,
    });
  });
});
