// i18n-namespace: validation
/** Every error code a rule can return. Each is a key in the `validation` namespace of the translation files. */
export const ERROR_CODES = [
  "required",
  "email.invalid",
  "mobile.invalid",
  "loginIdentifier.invalid",
  "password.tooShort",
  "password.needsLetterAndDigit",
  "password.mismatch",
  "name.tooShort",
  "name.lettersOnly",
  "name.twoWords",
  "name.tooLong",
  "terms.required",
  "licence.invalid",
  "years.invalid",
  "specialties.required",
  "specialties.tooMany",
  "specialties.unknown",
  "professionalType.invalid",
  "reason.tooShort",
  "reason.tooLong",
  "file.required",
  "file.identityTooMany",
  "file.empty",
  "file.tooLarge",
  "file.wrongType",
  "file.unreadable",
  "certificates.tooMany",
  "slot.window",
  "slot.step",
  "slot.duration",
  "closure.range",
  "closure.reason",
  "closure.past",
  "weekday.invalid",
  "booking.sessionType",
  "booking.notesTooLong",
  "booking.policyRequired",
  "booking.consentRequired",
  "booking.referenceInvalid",
  "booking.linkInvalid",
  "booking.priceInvalid",
  "booking.holdHoursInvalid",
  "booking.settingsMissing",
  "booking.termsChanged",
  "booking.unavailable",
  "booking.stale",
  "booking.authority",
  "booking.replayConflict",
  "booking.retryable",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export type Result = { ok: true; value: string } | { ok: false; code: ErrorCode };

/** Key inside the `validation` namespace. The caller picks the message in the current language. */
export function messageKey(code: ErrorCode): string {
  return code;
}
