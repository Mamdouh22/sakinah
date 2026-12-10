import type { Result } from "../codes";
import { email } from "./email";
import { mobile } from "./mobile";

/** A valid email or a valid mobile. A mobile comes back normalised, an email trimmed. */
export function loginIdentifier(value: string): Result {
  const asEmail = email(value);
  if (asEmail.ok) return asEmail;
  const asMobile = mobile(value);
  if (asMobile.ok) return asMobile;
  return { ok: false, code: "loginIdentifier.invalid" };
}
