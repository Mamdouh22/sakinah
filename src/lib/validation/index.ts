import type { Result } from "./codes";
import { certificates, identityDocument } from "./rules/documents";
import { bookingContact, bookingDataConsent, bookingHttpsUrl, bookingNotes, bookingPolicyAcceptance, bookingReference, bookingSessionType } from "./rules/booking";
import { bookingHoldHours, bookingPrice, bookingSettings } from "./rules/booking-settings";
import { email } from "./rules/email";
import { licence } from "./rules/licence";
import { loginIdentifier } from "./rules/login-identifier";
import { mobile } from "./rules/mobile";
import { name } from "./rules/name";
import { normalisePassword, password } from "./rules/password";
import { passwordConfirm } from "./rules/password-confirm";
import { professionalType } from "./rules/professional-type";
import { reason } from "./rules/reason";
import { required } from "./rules/required";
import { specialties } from "./rules/specialties";
import { terms } from "./rules/terms";
import { years } from "./rules/years";

export { ERROR_CODES, messageKey, type ErrorCode, type Result } from "./codes";
export { displayMobile, normaliseMobile } from "./normalise-phone";
export { normalisePassword, passwordConfirm };
export { closureRange } from "./rules/closure-range";
export { closureDate } from "./rules/closure-date";
export { closureReason } from "./rules/closure-reason";
export { slotDuration } from "./rules/slot-duration";
export { slotWindow } from "./rules/slot-window";
export { weekdaySet } from "./rules/weekday-set";
export { validateFile, type FileMeta, type FileResult } from "./rules/file";
export { bookingContact, bookingDataConsent, bookingFieldErrors, bookingHttpsUrl, bookingNotes, bookingPolicyAcceptance, bookingReference, bookingSessionType } from "./rules/booking";
export { bookingHoldHours, bookingPrice, bookingSettings } from "./rules/booking-settings";
export * from "./limits";

/** The single registry for booking-specific rules, including numeric piastre/hour settings. */
export const bookingRules = {
  contact: bookingContact,
  sessionType: bookingSessionType,
  notes: bookingNotes,
  policyAcceptance: bookingPolicyAcceptance,
  dataProcessingConsent: bookingDataConsent,
  reference: bookingReference,
  httpsUrl: bookingHttpsUrl,
  priceMinor: bookingPrice,
  holdHours: bookingHoldHours,
  settings: bookingSettings,
} as const;

/** The only place validation rules are listed. Rules are pure and take no locale. */
export const rules = {
  required,
  email,
  mobile,
  loginIdentifier,
  password,
  name,
  terms,
  licence,
  years,
  specialties,
  professionalType,
  reason,
  identityDocument,
  certificates,
  bookingDataConsent,
  bookingHttpsUrl,
  bookingNotes,
  bookingPolicyAcceptance,
  bookingReference,
  bookingSessionType,
} as const;

export type RuleName = keyof typeof rules;

export function validate(rule: RuleName, value: string): Result {
  return rules[rule](value);
}
export type { BookingSessionType } from "./rules/booking";
