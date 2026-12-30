import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { ReservationAuthority } from "./repo";
import { bookingHttpsUrl } from "@/lib/validation";

export const bookingIdIsValid = (id: unknown): id is string => typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
export function newCapability() { return randomBytes(32).toString("hex"); }
export function capabilityHash(secret: unknown) {
  return typeof secret === "string" && /^[a-f0-9]{64}$/.test(secret) ? createHash("sha256").update(secret).digest("hex") : null;
}
export function ownsAttempt(attempt: { capabilityHash: string; initiatingClientAccountId: string | null }, authority: ReservationAuthority) {
  if (authority.kind === "client") return authority.verified === true && attempt.initiatingClientAccountId === authority.accountId;
  if (attempt.initiatingClientAccountId !== null) return false;
  const a = Buffer.from(attempt.capabilityHash), b = Buffer.from(authority.capabilityHash);
  return a.length === b.length && timingSafeEqual(a, b);
}
export function ownsSummary(booking: { clientAccountId: string | null }, attempt: Parameters<typeof ownsAttempt>[0], authority: ReservationAuthority) {
  return authority.kind === "client"
    ? authority.verified === true && booking.clientAccountId === authority.accountId
    : booking.clientAccountId === null && ownsAttempt(attempt, authority);
}

/** Internal confirmed entitlement for 006. Public visibility/billing never select or redact this evidence. */
export function confirmedBookingEntitlement(
  booking: { clientAccountId:string|null; professionalId:string; status:string; sessionStartsAtSnapshot:Date; sessionLink:string|null },
  attempt: Parameters<typeof ownsAttempt>[0],
  authority: ReservationAuthority | {kind:"professional";accountId:string;verified:true},
) {
  const entitled = authority.kind === "professional" ? authority.verified && authority.accountId === booking.professionalId : ownsSummary(booking,attempt,authority);
  if (!entitled || booking.status !== "confirmed" || !booking.sessionLink || !bookingHttpsUrl(booking.sessionLink).ok) return null;
  return { status:"confirmed" as const, startsAt:new Date(booking.sessionStartsAtSnapshot), sessionLink:booking.sessionLink };
}
export const capabilityCookie = (attemptId: string) => `sk-booking-${attemptId}`;
export const capabilityCookieOptions = { httpOnly: true, secure: true, sameSite: "lax", path: "/" } as const;

/** Only zoned instants cross a DTO boundary; never infer the device's zone. */
export function bookingInstant(value: unknown): string | null {
  if (typeof value !== "string" || !/T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return null;
  const milliseconds = Date.parse(value);
  return Number.isFinite(milliseconds) ? new Date(milliseconds).toISOString() : null;
}
