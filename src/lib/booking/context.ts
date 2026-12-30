import "server-only";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { bookingAttempts, bookings } from "@/lib/db/schema";
import { getAccountState } from "@/lib/auth/guards";
import { serverClient } from "@/lib/auth/supabase";
import { now } from "@/lib/auth/clock";
import { bookingIdIsValid, capabilityCookie, capabilityHash, ownsAttempt } from "./access";
import type { BookingDeps } from "./service";

export async function bookingContext(locale: "ar" | "en", input: { attemptId?: string; bookingId?: string; newHash?: string }): Promise<BookingDeps | null> {
  try { return await resolveBookingContext(locale, input); } catch { return null; }
}

async function resolveBookingContext(locale: "ar" | "en", input: { attemptId?: string; bookingId?: string; newHash?: string }): Promise<BookingDeps | null> {
  const state = await getAccountState();
  let authority: BookingDeps["authority"];
  if (state.kind === "ok") {
    if (state.account.role !== "client") return null;
    const { data, error } = await (await serverClient()).auth.getUser();
    if (error || data.user?.id !== state.account.id || !data.user.email_confirmed_at) return null;
    authority = { kind: "client", accountId: state.account.id, verified: true };
    // A successful guest submit keeps its exact replay capability after sign-in/attachment.
    // A new or client-initiated attempt still uses the verified client's authority.
    if (bookingIdIsValid(input.attemptId)) {
      const hash = capabilityHash((await cookies()).get(capabilityCookie(input.attemptId))?.value);
      if (hash) {
        const [attempt] = await db().select({ capabilityHash: bookingAttempts.capabilityHash, initiatingClientAccountId: bookingAttempts.initiatingClientAccountId }).from(bookingAttempts).where(eq(bookingAttempts.id, input.attemptId));
        if (attempt && ownsAttempt(attempt, { kind: "guest", capabilityHash: hash })) authority = { kind: "guest", capabilityHash: hash };
      }
    }
  } else {
    if (state.kind !== "signedOut") return null;
    let attemptId = input.attemptId;
    if (input.bookingId) {
      if (!bookingIdIsValid(input.bookingId)) return null;
      const [row] = await db().select({ attemptId: bookings.attemptId }).from(bookings).where(eq(bookings.id, input.bookingId));
      attemptId = row?.attemptId;
    }
    const hash = input.newHash ?? (bookingIdIsValid(attemptId) ? capabilityHash((await cookies()).get(capabilityCookie(attemptId))?.value) : null);
    if (!hash) return null;
    authority = { kind: "guest", capabilityHash: hash };
  }
  const t = await getTranslations({ namespace: "reservation", locale });
  return { db: db(), authority, now,
    // Release prerequisites are deliberately closed: approved privacy/retention, real settings screens and 006.
    releaseReady: false,
    terms: { production: process.env.NODE_ENV === "production", mandatoryFloor: { text: t("floor"), version: `DRAFT-floor-1-${locale}` },
      consent: { text: t("consentText"), version: "DRAFT-consent-1", language: locale, approved: false } } };
}
