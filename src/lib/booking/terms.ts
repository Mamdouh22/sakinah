import { bookingPrice, bookingSettings, type BookingSessionType } from "@/lib/validation";
import { bookingPolicy } from "@/lib/validation/rules/booking-settings";

export type BookingLocale = "ar" | "en";
export type BookingSettings = {
  priceIndividualMinor: number | null;
  priceCoupleMinor: number | null;
  holdHours: number;
  policyAr: string | null;
  policyEn: string | null;
  revision: number;
  // Payment destinations never enter the accepted offer tuple. Readiness is checked under the reservation lock.
  instapayAddress?: string | null;
  vodafoneCashNumber?: string | null;
};
export type VersionedText = { text: string; version: string; language: BookingLocale; approved: boolean };
export type BookingOffer = {
  readonly offerId: string;
  readonly professionalRevision: number;
  readonly sessionType: BookingSessionType;
  readonly priceMinor: number;
  readonly policyText: string;
  readonly policyLanguage: BookingLocale;
  readonly mandatoryFloorText: string;
  readonly mandatoryFloorVersion: string;
  readonly consentText: string;
  readonly consentVersion: string;
  readonly consentLanguage: BookingLocale;
};
export type TermsInput = {
  settings: BookingSettings;
  locale: BookingLocale;
  sessionType: BookingSessionType;
  mandatoryFloor: { text: string; version: string } | null;
  consent: VersionedText | null;
  production: boolean;
};
export type TermsResult =
  | { ok: true; offer: BookingOffer }
  | { ok: false; code: "booking.settingsMissing" | "booking.termsChanged" };

const nonBlank = (value: string | null | undefined): value is string => typeof value === "string" && value.trim().length > 0;

/** Use the professional's authored text as-is, preferring the requested language then the other authored language. */
export function policyForLocale(settings: Pick<BookingSettings, "policyAr" | "policyEn">, locale: BookingLocale) {
  const preferred = locale === "ar" ? settings.policyAr : settings.policyEn;
  const fallback = locale === "ar" ? settings.policyEn : settings.policyAr;
  if (nonBlank(preferred)) return { text: preferred, language: locale } as const;
  if (nonBlank(fallback)) return { text: fallback, language: locale === "ar" ? "en" : "ar" } as const;
  return null;
}

/** Pure evaluation. Floor and consent copy are supplied by their owners; this module never invents either text. */
export function createBookingOffer(input: TermsInput, offerId: string): TermsResult {
  const { settings, mandatoryFloor, consent } = input;
  if (
    !Number.isSafeInteger(settings.revision) || settings.revision < 1 ||
    !bookingSettings(settings).ok ||
    !bookingPolicy(settings.policyAr) || !bookingPolicy(settings.policyEn) ||
    !nonBlank(mandatoryFloor?.text) || !nonBlank(mandatoryFloor?.version) ||
    !consent || !nonBlank(consent.text) || !nonBlank(consent.version) ||
    !/^[0-9a-f-]{36}$/i.test(offerId)
  ) return { ok: false, code: "booking.settingsMissing" };
  if (input.production && !consent.approved) return { ok: false, code: "booking.settingsMissing" };
  const policy = policyForLocale(settings, input.locale);
  const priceMinor = input.sessionType === "individual" ? settings.priceIndividualMinor : settings.priceCoupleMinor;
  if (!policy || priceMinor === null || !bookingPrice(priceMinor).ok) return { ok: false, code: "booking.settingsMissing" };
  return {
    ok: true,
    offer: {
      offerId,
      professionalRevision: settings.revision,
      sessionType: input.sessionType,
      priceMinor,
      policyText: policy.text,
      policyLanguage: policy.language,
      mandatoryFloorText: mandatoryFloor.text,
      mandatoryFloorVersion: mandatoryFloor.version,
      consentText: consent.text,
      consentVersion: consent.version,
      consentLanguage: consent.language,
    },
  };
}

/** Append-only offer history: an existing identifier can never be replaced by a different tuple. */
export function appendOffer(history: Readonly<Record<string, BookingOffer>>, offer: BookingOffer): Readonly<Record<string, BookingOffer>> | null {
  if (Object.hasOwn(history, offer.offerId)) return null;
  return Object.freeze({ ...history, [offer.offerId]: Object.freeze({ ...offer }) });
}

/** Full tuple comparison, including text/language and independent consent version. */
export function sameOffer(a: BookingOffer, b: BookingOffer): boolean {
  return a.offerId === b.offerId &&
    a.professionalRevision === b.professionalRevision &&
    a.sessionType === b.sessionType &&
    a.priceMinor === b.priceMinor &&
    a.policyText === b.policyText &&
    a.policyLanguage === b.policyLanguage &&
    a.mandatoryFloorText === b.mandatoryFloorText &&
    a.mandatoryFloorVersion === b.mandatoryFloorVersion &&
    a.consentText === b.consentText &&
    a.consentVersion === b.consentVersion &&
    a.consentLanguage === b.consentLanguage;
}

export function acceptedOfferIsCurrent(
  history: Readonly<Record<string, BookingOffer>>,
  acceptedOfferId: string,
  current: BookingOffer,
  sessionType: BookingSessionType,
  policyAccepted: boolean,
  dataProcessingConsent: boolean,
): boolean {
  const accepted = history[acceptedOfferId];
  return !!accepted && sameOffer(accepted, current) && accepted.sessionType === sessionType && policyAccepted && dataProcessingConsent;
}
