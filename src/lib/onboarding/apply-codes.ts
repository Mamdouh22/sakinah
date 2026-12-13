import type { FieldCode, SignUpField } from "@/lib/auth/sign-up-codes";

/**
 * The field names of the professional application form. Kept apart from the apply core so the form (a client component)
 * can use them without pulling server-only code into the browser bundle.
 */
export type ApplyField = SignUpField | "professionalType" | "specialties" | "yearsOfExperience" | "licenceNumber" | "identity" | "certificates";

/** Codes that are not field rules: they name a key of their own namespace (`apply.…`, `auth.…`). */
export type ApplyFieldCode = FieldCode;

/** The translation key for any code the apply form or the upload route can show. Validation codes live in `validation`. */
export function applyCodeKey(code: string): string {
  return code.startsWith("auth.") || code.startsWith("apply.") || code.startsWith("application.") ? code : `validation.${code}`;
}
