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
  "terms.required",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export type Result = { ok: true; value: string } | { ok: false; code: ErrorCode };

/** Key inside the `validation` namespace. The caller picks the message in the current language. */
export function messageKey(code: ErrorCode): string {
  return code;
}
