import { describe, expect, it } from "vitest";
import {
  bookingContact,
  bookingDataConsent,
  bookingHoldHours,
  bookingHttpsUrl,
  bookingNotes,
  bookingPolicyAcceptance,
  bookingPrice,
  bookingReference,
  bookingRules,
  bookingSessionType,
  bookingSettings,
} from "@/lib/validation";

describe("Stage 1C booking validation", () => {
  it("reuses shared name, Egyptian mobile normalisation and email rules", () => {
    expect(bookingContact({ name: "Amina Hassan", mobile: "01012345678", email: " a@example.com " })).toEqual({
      name: { ok: true, value: "Amina Hassan" },
      mobile: { ok: true, value: "+201012345678" },
      email: { ok: true, value: "a@example.com" },
      ok: true,
    });
    expect(bookingContact({ name: "", mobile: "", email: "" }).ok).toBe(false);
    expect(bookingContact({ name: "Amina", mobile: "01012345678", email: "a@example.com" }).name).toEqual({ ok: false, code: "name.twoWords" });
    expect(bookingContact({ name: "Amina Hassan", mobile: "0101234567", email: "a@example.com" }).mobile.ok).toBe(false);
    expect(bookingContact({ name: "Amina Hassan", mobile: "01012345678", email: "invalid" }).email.ok).toBe(false);
  });

  it("validates session type, notes and the two independent unchecked acceptances", () => {
    expect(bookingSessionType("individual").ok).toBe(true);
    expect(bookingSessionType("couple").ok).toBe(true);
    expect(bookingSessionType("group")).toEqual({ ok: false, code: "booking.sessionType" });
    expect(bookingNotes("x".repeat(500)).ok).toBe(true);
    expect(bookingNotes("x".repeat(501))).toEqual({ ok: false, code: "booking.notesTooLong" });
    expect(bookingNotes(undefined).ok).toBe(true);
    expect(bookingPolicyAcceptance(false).ok).toBe(false);
    expect(bookingDataConsent(false).ok).toBe(false);
    expect(bookingPolicyAcceptance("on").ok).toBe(true);
    expect(bookingDataConsent("true").ok).toBe(true);
  });

  it("enforces whole-EGP prices, integer 1–72 hour holds and complete settings", () => {
    expect(bookingRules.priceMinor).toBe(bookingPrice);
    expect(bookingRules.holdHours).toBe(bookingHoldHours);
    for (const amount of [5_000, 50_000, 500_000]) expect(bookingPrice(amount).ok).toBe(true);
    for (const amount of [4_999, 500_001, 50_050, 50_000.5, Number.NaN]) expect(bookingPrice(amount).ok).toBe(false);
    expect(bookingHoldHours(1).ok).toBe(true);
    expect(bookingHoldHours(72).ok).toBe(true);
    for (const hours of [0, 73, 1.5, Number.NaN]) expect(bookingHoldHours(hours).ok).toBe(false);
    expect(bookingSettings({ priceIndividualMinor: 50_000, priceCoupleMinor: 90_000, holdHours: 24 }).ok).toBe(true);
    expect(bookingSettings({ priceIndividualMinor: null, priceCoupleMinor: 90_000, holdHours: 24 }).ok).toBe(false);
  });

  it("validates the canonical reference shape and a full HTTPS URL", () => {
    expect(bookingReference("TH-2ABCD").ok).toBe(true);
    expect(bookingReference("TH-00000").ok).toBe(false);
    expect(bookingHttpsUrl("https://meet.example/session").ok).toBe(true);
    for (const link of ["http://meet.example/x", "https://", "https://user:secret@meet.example/x", "https://meet.example/x path", "javascript:alert(1)"]) {
      expect(bookingHttpsUrl(link).ok).toBe(false);
    }
  });
});
