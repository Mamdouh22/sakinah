import { describe, expect, it } from "vitest";
import { acceptedOfferIsCurrent, appendOffer, createBookingOffer, policyForLocale, sameOffer, type BookingOffer, type TermsInput } from "@/lib/booking/terms";

const input = (): TermsInput => ({
  settings: { priceIndividualMinor: 50_000, priceCoupleMinor: 90_000, holdHours: 24, policyAr: null, policyEn: "Authored English policy", revision: 3 },
  locale: "ar",
  sessionType: "individual",
  mandatoryFloor: { text: "Synthetic fixture of the source-defined mandatory floor", version: "floor-draft-1" },
  consent: { text: "Synthetic test-only consent fixture; not production copy", version: "consent-draft-1", language: "ar", approved: false },
  production: false,
});
const offer = (id = "00000000-0000-4000-8000-000000000001") => createBookingOffer(input(), id);
const builtOffer = (id?: string) => {
  const result = offer(id);
  if (!result.ok) throw new Error("test offer should be valid");
  return result.offer;
};

describe("Stage 4A offline full offer comparison", () => {
  it.each(["policyText", "policyLanguage", "mandatoryFloorText", "mandatoryFloorVersion", "consentText", "consentVersion", "consentLanguage", "sessionType", "priceMinor", "professionalRevision", "offerId"] as const)("%s changes cannot reuse an acceptance", (key) => {
    const first = builtOffer();
    const changed = { ...first, [key]: typeof first[key] === "number" ? Number(first[key]) + 1 : `${first[key]}-changed` } as BookingOffer;
    expect(sameOffer(first, changed)).toBe(false);
    expect(acceptedOfferIsCurrent({ [first.offerId]: first }, first.offerId, changed, "individual", true, true)).toBe(false);
  });
});

describe("booking terms and immutable offers", () => {
  it("requires complete settings and supplied floor and consent evidence", () => {
    expect(createBookingOffer({ ...input(), settings: { ...input().settings, policyEn: null } }, "00000000-0000-4000-8000-000000000001")).toEqual({ ok: false, code: "booking.settingsMissing" });
    expect(createBookingOffer({ ...input(), mandatoryFloor: null }, "00000000-0000-4000-8000-000000000001")).toEqual({ ok: false, code: "booking.settingsMissing" });
    expect(createBookingOffer({ ...input(), consent: null }, "00000000-0000-4000-8000-000000000001")).toEqual({ ok: false, code: "booking.settingsMissing" });
    expect(createBookingOffer({ ...input(), production: true }, "00000000-0000-4000-8000-000000000001")).toEqual({ ok: false, code: "booking.settingsMissing" });
  });

  it("shows authored policy fallback without translating or changing its language", () => {
    expect(policyForLocale(input().settings, "ar")).toEqual({ text: "Authored English policy", language: "en" });
    expect(builtOffer().policyText).toBe("Authored English policy");
    expect(builtOffer().policyLanguage).toBe("en");
  });

  it("binds the immutable offer to type, price, revision, text, floor and consent versions", () => {
    const current = builtOffer();
    const history = appendOffer({}, current)!;
    expect(acceptedOfferIsCurrent(history, current.offerId, current, "individual", true, true)).toBe(true);
    expect(acceptedOfferIsCurrent(history, current.offerId, { ...current, priceMinor: 90_000 }, "individual", true, true)).toBe(false);
    expect(acceptedOfferIsCurrent(history, current.offerId, { ...current, policyText: "changed" }, "individual", true, true)).toBe(false);
    expect(acceptedOfferIsCurrent(history, current.offerId, { ...current, mandatoryFloorVersion: "new-floor" }, "individual", true, true)).toBe(false);
    expect(acceptedOfferIsCurrent(history, current.offerId, { ...current, consentVersion: "new-consent" }, "individual", true, true)).toBe(false);
    expect(acceptedOfferIsCurrent(history, current.offerId, { ...current, sessionType: "couple" }, "couple", true, true)).toBe(false);
    expect(acceptedOfferIsCurrent(history, current.offerId, current, "individual", false, true)).toBe(false);
    expect(acceptedOfferIsCurrent(history, current.offerId, current, "individual", true, false)).toBe(false);
  });

  it("keeps old offer versions and refuses ID replacement or reuse", () => {
    const first = builtOffer();
    const history = appendOffer({}, first)!;
    const second: BookingOffer = { ...first, offerId: "00000000-0000-4000-8000-000000000002", priceMinor: 60_000 };
    const appended = appendOffer(history, second)!;
    expect(appended[first.offerId]).toEqual(first);
    expect(appendOffer(appended, { ...first, priceMinor: 70_000 })).toBeNull();
  });
});
