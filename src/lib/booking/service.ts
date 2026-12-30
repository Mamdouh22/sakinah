import "server-only";
import { bookingFieldErrors, bookingSessionType } from "@/lib/validation";
import { bookingIdIsValid } from "./access";
import { reserve, createAttempt, readForm, readSummary, type ReservationDeps, type ReserveInput } from "./repo";

export type BookingDeps = ReservationDeps & { releaseReady: boolean };
const denied = { ok: false as const, code: "booking.authority" as const };
const blocked = { ok: false as const, code: "booking.settingsMissing" as const };
const failed = { ok: false as const, code: "booking.retryable" as const };
const releaseBlocked = (deps: BookingDeps) => deps.terms.production && !deps.releaseReady;

/** The service is injectable for guarded integration tests; browser actions never accept dependencies or authority. */
export async function startReservation(deps: BookingDeps, input: { slotId: string; sessionType: "individual" | "couple"; locale: "ar" | "en"; capabilityHash: string }) {
  if (releaseBlocked(deps)) return blocked;
  if (!input || !bookingIdIsValid(input.slotId) || !bookingSessionType(input.sessionType).ok || !["ar", "en"].includes(input.locale)) return denied;
  try { return await createAttempt(deps, input); } catch { return failed; }
}
export async function reservationForm(deps: BookingDeps, id: string, locale: "ar" | "en", type?: "individual" | "couple") {
  if (releaseBlocked(deps)) return blocked;
  if (!bookingIdIsValid(id) || !["ar", "en"].includes(locale) || (type !== undefined && !bookingSessionType(type).ok)) return denied;
  try { return await readForm(deps, id, locale, type); } catch { return failed; }
}
export async function submitReservation(deps: BookingDeps, input: ReserveInput) {
  if (releaseBlocked(deps)) return blocked;
  if (!input || !bookingIdIsValid(input.attemptId) || !bookingIdIsValid(input.acceptedOfferId)) return denied;
  const contact = input.contact;
  if (!contact || [contact.name, contact.email, contact.mobile].some((v) => typeof v !== "string") || (input.notes != null && typeof input.notes !== "string")) return denied;
  const fieldErrors = bookingFieldErrors(input);
  if (Object.keys(fieldErrors).length) return { ok: false as const, code: "invalid" as const, fieldErrors };
  try { return await reserve(deps, input); } catch { return failed; }
}
export async function reservationSummary(deps: Pick<BookingDeps, "db" | "authority">, id: string) {
  try { return await readSummary(deps, id); } catch { return failed; }
}
