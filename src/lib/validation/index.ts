import type { Result } from "./codes";
import { certificates, identityDocument } from "./rules/documents";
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
export * from "./limits";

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
} as const;

export type RuleName = keyof typeof rules;

export function validate(rule: RuleName, value: string): Result {
  return rules[rule](value);
}
