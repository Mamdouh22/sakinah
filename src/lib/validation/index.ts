import type { Result } from "./codes";
import { email } from "./rules/email";
import { loginIdentifier } from "./rules/login-identifier";
import { mobile } from "./rules/mobile";
import { name } from "./rules/name";
import { normalisePassword, password } from "./rules/password";
import { passwordConfirm } from "./rules/password-confirm";
import { required } from "./rules/required";
import { terms } from "./rules/terms";

export { ERROR_CODES, messageKey, type ErrorCode, type Result } from "./codes";
export { displayMobile, normaliseMobile } from "./normalise-phone";
export { normalisePassword, passwordConfirm };

/** The only place validation rules are listed. Rules are pure and take no locale. */
export const rules = { required, email, mobile, loginIdentifier, password, name, terms } as const;

export type RuleName = keyof typeof rules;

export function validate(rule: RuleName, value: string): Result {
  return rules[rule](value);
}
