import "server-only";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { AppDb } from "@/lib/db/types";
import { bookingAttempts, bookingContinuations, bookings } from "@/lib/db/schema";
import { issueTokenInTransaction } from "@/lib/auth/tokens";
import { withProfessionalWriteLock } from "@/lib/availability/write-lock";
import { bookingIdIsValid, ownsAttempt } from "./access";
import { attachGuestBooking } from "./repo";

export type ContinuationAuthority = { id: string; secretHash: string } | { id: string; accountId: string; tokenId: string };
export type VerifiedClient = { accountId: string; role: string; email: string; verified: boolean };
export const continuationCookie = (id: string) => `sk-continuation-${id}`;
export const bridgePath = (id: string) => `/reserve/continue/${id}`;
const denied = { ok: false as const, code: "booking.authority" as const };

/** Authority objects are private handoffs from HTTP-only cookies or successful exact token consumption. */
export function permitsContinuation(row: typeof bookingContinuations.$inferSelect, authority: ContinuationAuthority) {
  return row.id === authority.id && ("secretHash" in authority
    ? row.secretHash === authority.secretHash
    : row.signupAccountId === authority.accountId && row.confirmationTokenId === authority.tokenId && row.confirmationConsumedAt !== null);
}

export async function readContinuation(db: AppDb, authority: ContinuationAuthority) {
  if (!bookingIdIsValid(authority.id)) return null;
  const [row] = await db.select().from(bookingContinuations).where(eq(bookingContinuations.id, authority.id));
  return row && permitsContinuation(row, authority) ? row : null;
}

export async function createContinuation(db: AppDb, attemptId: string, attemptHash: string, secretHash: string, locale: "ar" | "en", now: Date) {
  if (!bookingIdIsValid(attemptId)) return denied;
  const [hint] = await db.select().from(bookingAttempts).where(eq(bookingAttempts.id, attemptId));
  if (!hint || !ownsAttempt(hint, { kind: "guest", capabilityHash: attemptHash })) return denied;
  // Reservation submit takes this same parent before booking/attempt locks and child FK writes.
  return withProfessionalWriteLock(db, hint.professionalId, async (tx) => {
    const [attempt] = await tx.select().from(bookingAttempts).where(eq(bookingAttempts.id, attemptId)).for("update");
    if (!attempt || !ownsAttempt(attempt, { kind: "guest", capabilityHash: attemptHash })) return denied;
    const [booking] = await tx.select({ id: bookings.id, owner: bookings.clientAccountId }).from(bookings).where(eq(bookings.attemptId, attemptId));
    if (booking?.owner) return denied;
    const id = randomUUID();
    await tx.insert(bookingContinuations).values({ id, attemptId, bookingId: booking?.id ?? null, secretHash, locale, createdAt: now, updatedAt: now });
    return { ok: true as const, id };
  });
}

/** Issue/invalidate/rebind are one commit. A refused binding rolls back the newly issued token too. */
export async function issueContinuationToken(db: AppDb, authority: ContinuationAuthority, accountId: string, now: Date, mode: "signup" | "resend") {
  if (!("secretHash" in authority)) throw new Error("Continuation authority required");
  return db.transaction(async (tx) => {
    const issued = await issueTokenInTransaction(tx, accountId, "confirm_email", now, authority.id);
    const row = await readContinuation(tx, authority);
    if (!row || !row.bookingId || row.state !== "pending" || (mode === "signup" ? row.signupAccountId !== null : row.signupAccountId !== accountId)) throw new Error("Continuation binding refused");
    await tx.update(bookingContinuations).set({ signupAccountId: accountId, confirmationTokenId: issued.tokenId, confirmationConsumedAt: null, updatedAt: now }).where(eq(bookingContinuations.id, row.id));
    return issued.token;
  });
}

/** Select only this context. The account email, mobile or latest booking never selects a reservation. */
export async function completeContinuation(db: AppDb, authority: ContinuationAuthority, client: VerifiedClient, now: Date) {
  if (!client.verified || client.role !== "client") return denied;
  const hint = await readContinuation(db, authority);
  if (!hint) return denied;
  if (hint.bookingId) return attachGuestBooking(db, authority, client, now);
  const [attemptHint] = await db.select().from(bookingAttempts).where(eq(bookingAttempts.id, hint.attemptId));
  if (!attemptHint) return denied;
  return withProfessionalWriteLock(db, attemptHint.professionalId, async (tx) => {
    const [attempt] = await tx.select().from(bookingAttempts).where(eq(bookingAttempts.id, hint.attemptId)).for("update");
    const [booking] = await tx.select({ id: bookings.id }).from(bookings).where(eq(bookings.attemptId, hint.attemptId));
    const [row] = await tx.select().from(bookingContinuations).where(eq(bookingContinuations.id, hint.id)).for("update");
    if (!attempt || !row || !permitsContinuation(row, authority) || booking || (attempt.initiatingClientAccountId !== null && attempt.initiatingClientAccountId !== client.accountId)) return denied;
    if (row.state === "consumed" && row.signupAccountId !== client.accountId) return denied;
    await tx.update(bookingAttempts).set({ initiatingClientAccountId: client.accountId, updatedAt: now }).where(eq(bookingAttempts.id, attempt.id));
    await tx.update(bookingContinuations).set({ signupAccountId: client.accountId, state: "consumed", consumedAt: row.consumedAt ?? now, updatedAt: now }).where(eq(bookingContinuations.id, row.id));
    return { ok: true as const, attemptId: attempt.id };
  });
}
