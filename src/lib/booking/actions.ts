"use server";
import { cookies } from "next/headers";
import { getLocale } from "next-intl/server";
import { capabilityCookie, capabilityCookieOptions, capabilityHash, newCapability } from "./access";
import { bookingContext } from "./context";
import { startReservation, reservationForm, submitReservation } from "./service";
import type { ReserveInput } from "./repo";

const denied = { ok: false as const, code: "booking.authority" as const };
export async function createBookingAttempt(input: { slotId: string; sessionType: "individual" | "couple" }) {
  const locale = await getLocale() === "en" ? "en" : "ar";
  const secret = newCapability(), hash = capabilityHash(secret)!;
  const deps = await bookingContext(locale, { newHash: hash });
  if (!deps) return denied;
  const result = await startReservation(deps, { ...input, locale, capabilityHash: hash });
  if (result.ok) (await cookies()).set(capabilityCookie(result.attemptId), secret, capabilityCookieOptions);
  return result;
}
export async function refreshReservationOffer(attemptId: string, sessionType: "individual" | "couple") {
  const locale = await getLocale() === "en" ? "en" : "ar";
  const deps = await bookingContext(locale, { attemptId });
  return deps ? reservationForm(deps, attemptId, locale, sessionType) : denied;
}
export async function reserve(input: ReserveInput) {
  const locale = await getLocale() === "en" ? "en" : "ar";
  const deps = await bookingContext(locale, { attemptId: input?.attemptId });
  return deps ? submitReservation(deps, input) : denied;
}
