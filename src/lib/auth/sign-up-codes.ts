import { messageKey, type ErrorCode } from "@/lib/validation";

/**
 * The field names and message codes of sign-up. Kept apart from the sign-up core so the form (a client component) can use
 * them without pulling server-only code into the browser bundle.
 */
export type SignUpField = "fullName" | "email" | "mobile" | "password" | "passwordConfirm" | "acceptTerms";

/** A message key: a code from the shared validation module (`name.tooShort`) or an `auth.*` code (`auth.emailTaken`). */
export type FieldCode = ErrorCode | "auth.emailTaken" | "auth.mobileTaken";

/** Key to use with the translations for a field code: `validation.name.tooShort`, `auth.emailTaken`. */
export function fieldCodeKey(code: FieldCode): string {
  return code.startsWith("auth.") ? code : `validation.${messageKey(code as ErrorCode)}`;
}
