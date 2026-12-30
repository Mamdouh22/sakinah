"use server";
import { cookies } from "next/headers";
import { getLocale } from "next-intl/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { bookings } from "@/lib/db/schema";
import { now } from "@/lib/auth/clock";
import { redirect } from "@/i18n/navigation";
import { bookingIdIsValid, capabilityCookie, capabilityCookieOptions, capabilityHash, newCapability } from "./access";
import { completeContinuation, continuationCookie, createContinuation } from "./continuation";
import { continuationAuthority, verifiedContinuationClient } from "./continuation-http";

export async function beginBookingContinuation(input: { attemptId?: string; bookingId?: string }) {
  let attemptId = input?.attemptId;
  if (bookingIdIsValid(input?.bookingId)) {
    const [booking] = await db().select({ attemptId: bookings.attemptId }).from(bookings).where(eq(bookings.id, input.bookingId));
    attemptId = booking?.attemptId;
  }
  if (!bookingIdIsValid(attemptId)) return { ok: false as const };
  const attemptHash = capabilityHash((await cookies()).get(capabilityCookie(attemptId))?.value);
  if (!attemptHash) return { ok: false as const };
  const secret = newCapability(), locale = await getLocale() === "en" ? "en" : "ar";
  const result = await createContinuation(db(), attemptId, attemptHash, capabilityHash(secret)!, locale, now());
  if (result.ok) (await cookies()).set(continuationCookie(result.id), secret, capabilityCookieOptions);
  return result;
}
export async function finishBookingContinuation(id: string) {
  const authority = await continuationAuthority(id), client = await verifiedContinuationClient();
  if (!authority || !client) return { ok: false as const };
  const result = await completeContinuation(db(), authority, client, now());
  if (result.ok) redirect({ href: "bookingId" in result ? `/reserve/summary/${result.bookingId}` : `/reserve?attempt=${result.attemptId}`, locale: await getLocale() === "en" ? "en" : "ar" });
  return { ok: false as const };
}
