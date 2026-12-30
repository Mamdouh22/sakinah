import type { ErrorCode, Result } from "../codes";
import { email } from "./email";
import { mobile } from "./mobile";
import { name } from "./name";

export type BookingSessionType = "individual" | "couple";

export function bookingSessionType(value: string): Result {
  return value === "individual" || value === "couple"
    ? { ok: true, value }
    : { ok: false, code: "booking.sessionType" };
}

export function bookingNotes(value: string | null | undefined): Result {
  if (value == null || value === "") return { ok: true, value: "" };
  return [...value].length <= 500
    ? { ok: true, value }
    : { ok: false, code: "booking.notesTooLong" };
}

export function bookingPolicyAcceptance(value: string | boolean): Result {
  return value === true || value === "on" || value === "true"
    ? { ok: true, value: "true" }
    : { ok: false, code: "booking.policyRequired" };
}

export function bookingDataConsent(value: string | boolean): Result {
  return value === true || value === "on" || value === "true"
    ? { ok: true, value: "true" }
    : { ok: false, code: "booking.consentRequired" };
}

export function bookingReference(value: string): Result {
  return /^TH-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$/.test(value)
    ? { ok: true, value }
    : { ok: false, code: "booking.referenceInvalid" };
}

export function bookingHttpsUrl(value: string): Result {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password || /\s/.test(value)) throw new Error("invalid");
    return { ok: true, value: url.toString() };
  } catch {
    return { ok: false, code: "booking.linkInvalid" };
  }
}

export function bookingContact(input: { name: string; mobile: string; email: string }) {
  const validName = input.name ? name(input.name) : { ok: false as const, code: "required" as const };
  const validMobile = input.mobile ? mobile(input.mobile) : { ok: false as const, code: "required" as const };
  const validEmail = input.email ? email(input.email) : { ok: false as const, code: "required" as const };
  return { name: validName, mobile: validMobile, email: validEmail, ok: validName.ok && validMobile.ok && validEmail.ok };
}

/** Shared form validation; field association is identical in the browser and server action. */
export function bookingFieldErrors(input: { contact: { name: string; mobile: string; email: string }; notes?: string | null; sessionType: string; policyAccepted: boolean; dataProcessingConsent: boolean }) {
  const contact = bookingContact(input.contact);
  const checks = { name: contact.name, mobile: contact.mobile, email: contact.email, notes: bookingNotes(input.notes),
    sessionType: bookingSessionType(input.sessionType), policyAccepted: bookingPolicyAcceptance(input.policyAccepted === true), dataProcessingConsent: bookingDataConsent(input.dataProcessingConsent === true) };
  const errors: Record<string, ErrorCode> = {};
  for (const [field, result] of Object.entries(checks)) if (!result.ok) errors[field] = result.code;
  return errors;
}
