import "server-only";
import { createHash, randomInt, randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import type { AppDb } from "@/lib/db/types";
import { availabilitySlots, bookingAttempts, bookingContinuations, bookings, professionalAccounts, professionalApplications, profiles, reviewDecisions } from "@/lib/db/schema";
import { permitsContinuation, readContinuation, type ContinuationAuthority, type VerifiedClient } from "./continuation";
import { withProfessionalWriteLock, type WriteProbe } from "@/lib/availability/write-lock";
import { findOverlappingSlots, readClosuresOnDay, readWeeklyDaysOff } from "@/lib/availability/repo";
import { closureFromRow } from "@/lib/availability/closures";
import { slotEnd } from "@/lib/availability/slots";
import { cairoDay } from "@/lib/time";
import { bookingContact, bookingNotes, bookingSessionType, type BookingSessionType } from "@/lib/validation";
import { decideLifecycle, type LifecycleEvent, type LifecycleInput } from "./lifecycle";
import { calculateCreationDeadlines, classifyNotice } from "./notice";
import { appendOffer, createBookingOffer, sameOffer, type BookingOffer, type TermsInput } from "./terms";
import { bookingIdIsValid, bookingInstant, ownsAttempt as owns, ownsSummary } from "./access";
import { evaluateEligibility } from "./eligibility";
import { readProfessional } from "@/lib/discovery/repo";
import type { ErrorCode } from "@/lib/validation/codes";
import { bookingReady, paymentInstructions } from "@/lib/validation/rules/booking-settings";

type Booking = typeof bookings.$inferSelect;
const ACTIVE = ["awaiting", "review", "rejected", "confirmed"] as const;
/** Internal trusted handoff: callers resolve provider-verified identity/capability before entering SQL. No action accepts this object. */
export type ReservationAuthority = { kind: "guest"; capabilityHash: string } | { kind: "client"; accountId: string; verified: true };
export type ReserveInput = {
  attemptId: string; sessionType: BookingSessionType; acceptedOfferId: string;
  contact: { name: string; email: string; mobile: string }; notes?: string | null;
  policyAccepted: boolean; dataProcessingConsent: boolean;
};
export type ReservationDeps = {
  db: AppDb; authority: ReservationAuthority; now: () => Date;
  terms: Pick<TermsInput, "mandatoryFloor" | "consent" | "production">;
  reference?: () => string;
  probe?: WriteProbe;
};
const denied = { ok: false as const, code: "booking.authority" as const };
const unavailable = { ok: false as const, code: "booking.unavailable" as const };
const stale = { ok: false as const, code: "booking.stale" as const };
const retryable = { ok: false as const, code: "booking.retryable" as const };

/** Attachment changes ownership only. It never refreshes a hold, rewrites evidence or claims another booking. */
export async function attachGuestBooking(db: AppDb, authority: ContinuationAuthority, client: VerifiedClient, now: Date) {
  if (!client.verified || client.role !== "client") return denied;
  const hint = await readContinuation(db, authority);
  if (!hint?.bookingId) return denied;
  const [bookingHint] = await db.select().from(bookings).where(eq(bookings.id, hint.bookingId));
  if (!bookingHint) return denied;
  return withProfessionalWriteLock(db, bookingHint.professionalId, async (tx) => {
    if (bookingHint.slotId) await tx.select({ id: availabilitySlots.id }).from(availabilitySlots).where(eq(availabilitySlots.id, bookingHint.slotId)).for("update");
    const [booking] = await tx.select().from(bookings).where(eq(bookings.id, bookingHint.id)).for("update");
    const [row] = await tx.select().from(bookingContinuations).where(eq(bookingContinuations.id, hint.id)).for("update");
    if (!booking || !row || !permitsContinuation(row, authority) || row.bookingId !== booking.id || row.attemptId !== booking.attemptId ||
      booking.clientEmail.toLowerCase() !== client.email.trim().toLowerCase() ||
      (row.signupAccountId !== null && row.signupAccountId !== client.accountId) ||
      (booking.clientAccountId !== null && booking.clientAccountId !== client.accountId) ||
      (row.state === "consumed" && booking.clientAccountId !== client.accountId)) return denied;
    await tx.update(bookings).set({ clientAccountId: client.accountId }).where(eq(bookings.id, booking.id));
    await tx.update(bookingContinuations).set({ signupAccountId: client.accountId, state: "consumed", consumedAt: row.consumedAt ?? now, updatedAt: now }).where(eq(bookingContinuations.id, row.id));
    return { ok: true as const, bookingId: booking.id };
  });
}

export function postgresFailure(error: unknown): { code?: string; constraint?: string } {
  for (let e = error, depth = 0; e && typeof e === "object" && depth < 6; depth++) {
    const record = e as { code?: string; constraint_name?: string; cause?: unknown };
    if (record.code) return { code: record.code, constraint: record.constraint_name };
    e = record.cause;
  }
  return {};
}
export function generateBookingReference() {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  return `TH-${Array.from({ length: 5 }, () => alphabet[randomInt(alphabet.length)]).join("")}`;
}
/** Explicit allowlist, including accepted evidence; never contacts, notes or joining links. */
function summary(row: Booking) {
  return {
    id: row.id, reference: row.reference, professionalId: row.professionalId, status: row.status,
    sessionType: row.sessionType, priceMinor: row.priceMinor, startsAt: row.sessionStartsAtSnapshot,
    durationMinutes: row.durationMinutesSnapshot, noticeClass: row.noticeClass, uploadCutoffAt: row.uploadCutoffAt,
    policySnapshot: row.policySnapshot, policyLanguage: row.policyLanguage, mandatoryFloorSnapshot: row.mandatoryFloorSnapshot,
    termsRevision: row.termsRevision, dataConsentSnapshot: row.dataConsentSnapshot,
    dataConsentVersion: row.dataConsentVersion, dataConsentLanguage: row.dataConsentLanguage,
  };
}

/** All selection checks use the same eligibility module as atomic reservation. Called under the parent lock. */
async function selection(tx: AppDb, slotId: string, now: Date) {
  const [slot] = await tx.select().from(availabilitySlots).where(eq(availabilitySlots.id, slotId));
  if (!slot) return null;
  const professional = await readProfessional(tx, slot.professionalId);
  const [settings] = await tx.select().from(professionalAccounts).where(eq(professionalAccounts.accountId, slot.professionalId));
  if (!professional || !settings || !bookingReady(settings) || !bookingInstant(slot.startsAt.toISOString())) return null;
  const closures = (await readClosuresOnDay(tx, slot.professionalId, cairoDay(slot.startsAt))).flatMap((row) => closureFromRow(row) ?? []);
  const eligible = evaluateEligibility({ professional: { id: slot.professionalId, role: "professional", acceptsShortNotice: settings.acceptsShortNotice }, slot, now,
    closures, weekdaysOff: await readWeeklyDaysOff(tx, slot.professionalId), otherSlots: await findOverlappingSlots(tx, slot.professionalId, slot.startsAt, slotEnd(slot)) });
  if (!eligible.ok) return null;
  const deadlines = calculateCreationDeadlines(now, slot.startsAt, settings.holdHours, eligible.noticeClass);
  return deadlines ? { slot, professional, settings, noticeClass: eligible.noticeClass, cutoff: deadlines.uploadCutoffAt } : null;
}

export async function createAttempt(deps: ReservationDeps, input: { slotId: string; sessionType: "individual" | "couple"; locale: "ar" | "en"; capabilityHash: string }) {
  if (!bookingIdIsValid(input.slotId)) return unavailable;
  const [hint] = await deps.db.select({ professionalId: availabilitySlots.professionalId }).from(availabilitySlots).where(eq(availabilitySlots.id, input.slotId));
  if (!hint) return unavailable;
  return withProfessionalWriteLock(deps.db, hint.professionalId, async (tx) => {
    const now = deps.now(), chosen = await selection(tx, input.slotId, now);
    if (!chosen) return unavailable;
    const built = createBookingOffer({ ...deps.terms, settings: { ...chosen.settings, revision: chosen.settings.bookingTermsRevision }, locale: input.locale, sessionType: input.sessionType }, randomUUID());
    if (!built.ok) return built;
    const id = randomUUID();
    await tx.insert(bookingAttempts).values({ id, capabilityHash: input.capabilityHash, professionalId: hint.professionalId, slotId: input.slotId, originalSlotId: input.slotId,
      initiatingClientAccountId: deps.authority.kind === "client" ? deps.authority.accountId : null, locale: input.locale,
      offers: { [built.offer.offerId]: built.offer }, currentOfferId: built.offer.offerId, createdAt: now, updatedAt: now });
    return { ok: true as const, attemptId: id };
  });
}

export async function readForm(deps: ReservationDeps, id: string, locale: "ar" | "en", type?: "individual" | "couple") {
  if (!bookingIdIsValid(id)) return denied;
  const [hint] = await deps.db.select().from(bookingAttempts).where(eq(bookingAttempts.id, id));
  if (!hint || !owns(hint, deps.authority)) return denied;
  return withProfessionalWriteLock(deps.db, hint.professionalId, async (tx) => {
    const [attempt] = await tx.select().from(bookingAttempts).where(eq(bookingAttempts.id, id)).for("update");
    if (!attempt || !owns(attempt, deps.authority)) return denied;
    const [existing] = await tx.select({ id: bookings.id }).from(bookings).where(eq(bookings.attemptId, id));
    if (existing) return { ok: true as const, bookingId: existing.id };
    const chosen = attempt.slotId ? await selection(tx, attempt.slotId, deps.now()) : null;
    if (!chosen || chosen.slot.professionalId !== attempt.professionalId) return unavailable;
    const history = attempt.offers as Record<string, BookingOffer>, old = history[attempt.currentOfferId];
    if (!old) return denied;
    const built = createBookingOffer({ ...deps.terms, settings: { ...chosen.settings, revision: chosen.settings.bookingTermsRevision }, locale, sessionType: type ?? old.sessionType }, attempt.currentOfferId);
    if (!built.ok) return built;
    const offer = sameOffer(old, built.offer) ? old : { ...built.offer, offerId: randomUUID() };
    if (offer.offerId !== old.offerId || attempt.locale !== locale) {
      await tx.update(bookingAttempts).set({ locale, offers: offer.offerId === old.offerId ? history : appendOffer(history, offer)!, currentOfferId: offer.offerId, updatedAt: deps.now() }).where(eq(bookingAttempts.id, id));
    }
    let prefill = { name: "", mobile: "", email: "" };
    if (deps.authority.kind === "client") {
      const [own] = await tx.select({ name: profiles.fullName, mobile: profiles.mobile, email: profiles.email }).from(profiles).where(eq(profiles.id, deps.authority.accountId));
      if (own) prefill = own;
    }
    return { ok: true as const, form: { attemptId: id, offer, professionalName: chosen.professional.name,
      startsAt: chosen.slot.startsAt.toISOString(), durationMinutes: chosen.slot.durationMinutes, noticeClass: chosen.noticeClass, uploadCutoffAt: chosen.cutoff.toISOString(), prefill } };
  });
}

export async function readSummary(deps: Pick<ReservationDeps, "db" | "authority">, id: string) {
  if (!bookingIdIsValid(id)) return denied;
  const [row] = await deps.db.select().from(bookings).where(eq(bookings.id, id));
  if (!row) return denied;
  const [attempt] = await deps.db.select().from(bookingAttempts).where(eq(bookingAttempts.id, row.attemptId));
  if (!attempt || !ownsSummary(row, attempt, deps.authority)) return denied;
  const [professional] = await deps.db.select({ name: profiles.fullName, type:professionalApplications.professionalType }).from(profiles)
    .leftJoin(professionalAccounts,eq(professionalAccounts.accountId,profiles.id))
    .leftJoin(reviewDecisions,eq(reviewDecisions.id,professionalAccounts.approvalDecisionId))
    .leftJoin(professionalApplications,eq(professionalApplications.id,reviewDecisions.applicationId)).where(eq(profiles.id, row.professionalId));
  return { ok: true as const, booking: { ...summary(row), professionalName: professional?.name ?? "", professionalType:professional?.type ?? null, startsAt: row.sessionStartsAtSnapshot.toISOString(), uploadCutoffAt: row.uploadCutoffAt.toISOString() } };
}
async function activeOwner(tx: AppDb, slotId: string) {
  const [owner] = await tx.select({ id: bookings.id }).from(bookings)
    .where(and(eq(bookings.slotId, slotId), inArray(bookings.status, [...ACTIVE])));
  return owner?.id ?? null;
}
class RestartReplay extends Error {}
class AtomicWriteFailed extends Error {}

/** Whole-transaction reference retry: a failed INSERT never leaves an aborted transaction in use. */
export async function reserve(deps: ReservationDeps, input: ReserveInput): Promise<{ ok: true; booking: ReturnType<typeof summary> } | { ok: false; code: ErrorCode; offer?: BookingOffer }> {
  const contact = bookingContact(input.contact);
  const notes = bookingNotes(input.notes);
  for (const result of [contact.name, contact.email, contact.mobile, notes, bookingSessionType(input.sessionType)]) {
    if (!result.ok) return { ok: false as const, code: result.code };
  }
  if (!notes.ok) return { ok: false as const, code: notes.code };
  const normalized = {
    name: contact.name.ok ? contact.name.value : "", email: contact.email.ok ? contact.email.value : "",
    mobile: contact.mobile.ok ? contact.mobile.value : "", notes: notes.value || null,
    sessionType: input.sessionType, acceptedOfferId: input.acceptedOfferId,
    policyAccepted: input.policyAccepted === true, dataProcessingConsent: input.dataProcessingConsent === true,
  };
  const fingerprint = createHash("sha256").update(JSON.stringify(normalized)).digest("hex");
  for (let tries = 0; tries < 5; tries++) {
    try {
      // Authorised non-locking hint only. Rechecked after waiting. Durable booking identity wins over a deleted slot.
      const [hint] = await deps.db.select({ id: bookingAttempts.id, capabilityHash: bookingAttempts.capabilityHash,
        initiatingClientAccountId: bookingAttempts.initiatingClientAccountId, professionalId: bookingAttempts.professionalId, slotId: bookingAttempts.slotId,
      }).from(bookingAttempts).where(eq(bookingAttempts.id, input.attemptId));
      if (!hint || !owns(hint, deps.authority)) return denied;
      const [successHint] = await deps.db.select({ id: bookings.id, professionalId: bookings.professionalId, slotId: bookings.slotId })
        .from(bookings).where(eq(bookings.attemptId, hint.id));
      const professionalId = successHint?.professionalId ?? hint.professionalId;
      return await withProfessionalWriteLock(deps.db, professionalId, async (tx) => {
        const slotId = successHint ? successHint.slotId : hint.slotId;
        const [slot] = slotId ? await tx.select().from(availabilitySlots).where(and(eq(availabilitySlots.id, slotId), eq(availabilitySlots.professionalId, professionalId))).for("update") : [];
        const [existing] = await tx.select().from(bookings).where(eq(bookings.attemptId, hint.id)).for("update");
        const [attempt] = await tx.select().from(bookingAttempts).where(eq(bookingAttempts.id, hint.id)).for("update");
        if (!attempt || !owns(attempt, deps.authority) || attempt.professionalId !== professionalId) return denied;
        if (existing) {
          if (!successHint) throw new RestartReplay();
          if (existing.professionalId !== professionalId || attempt.inputFingerprint !== fingerprint) return { ok: false as const, code: "booking.replayConflict" as const };
          return { ok: true as const, booking: summary(existing) };
        }
        if (successHint || !slot || slot.id !== attempt.slotId || slot.id !== attempt.originalSlotId) return unavailable;
        const now = deps.now();
        const [professional] = await tx.select().from(profiles).where(eq(profiles.id, professionalId));
        const [settings] = await tx.select().from(professionalAccounts).where(eq(professionalAccounts.accountId, professionalId));
        if (!professional || !settings || !bookingReady(settings)) return { ok: false as const, code: "booking.settingsMissing" as const };
        const offers = attempt.offers as Record<string, BookingOffer>;
        const accepted = offers[input.acceptedOfferId];
        const current = createBookingOffer({ ...deps.terms,
          settings: { ...settings, revision: settings.bookingTermsRevision },
          locale: attempt.locale as "ar" | "en", sessionType: input.sessionType,
        }, attempt.currentOfferId);
        if (!current.ok) return current;
        if (!accepted || input.acceptedOfferId !== attempt.currentOfferId || !sameOffer({ ...accepted, offerId: input.acceptedOfferId }, current.offer)) {
          const refreshed = { ...current.offer, offerId: randomUUID() };
          const history = appendOffer(offers, refreshed);
          if (!history) throw new AtomicWriteFailed();
          await tx.update(bookingAttempts).set({ offers: history, currentOfferId: refreshed.offerId, updatedAt: now }).where(eq(bookingAttempts.id, attempt.id));
          return { ok: false as const, code: "booking.termsChanged" as const, offer: refreshed };
        }
        const closures = (await readClosuresOnDay(tx, professionalId, cairoDay(slot.startsAt))).flatMap((row) => closureFromRow(row) ?? []);
        const eligibility = { professional: { id: professionalId, role: professional.role, acceptsShortNotice: settings.acceptsShortNotice }, slot, now,
          closures, weekdaysOff: await readWeeklyDaysOff(tx, professionalId), otherSlots: await findOverlappingSlots(tx, professionalId, slot.startsAt, slotEnd(slot)) };
        const decision = decideLifecycle({ booking: null, slot, activeOwnerBookingId: await activeOwner(tx, slot.id), expectedVersion: null,
          actor: "client", authorised: true, event: { type: "reserve", eligibility, offers: { ...offers, [input.acceptedOfferId]: { ...accepted, offerId: input.acceptedOfferId } },
            acceptedOfferId: input.acceptedOfferId, currentOffer: current.offer, sessionType: input.sessionType,
            policyAccepted: normalized.policyAccepted, dataProcessingConsent: normalized.dataProcessingConsent } });
        await deps.probe?.("afterRead", tx);
        if (!decision.ok) return decision;
        const noticeClass = classifyNotice(now, slot.startsAt, settings.acceptsShortNotice);
        if (noticeClass === "not_bookable") return unavailable;
        const deadlines = calculateCreationDeadlines(now, slot.startsAt, settings.holdHours, noticeClass);
        if (!deadlines) return unavailable;
        await deps.probe?.("beforeWrite", tx);
        const offer = current.offer;
        const [booking] = await tx.insert(bookings).values({
          paymentInstructionsSnapshot: paymentInstructions(settings),
          id: randomUUID(), reference: (deps.reference ?? generateBookingReference)(), attemptId: attempt.id,
          slotId: slot.id, originalSlotId: slot.id, professionalId, clientAccountId: deps.authority.kind === "client" ? deps.authority.accountId : null,
          clientName: normalized.name!, clientMobile: normalized.mobile!, clientEmail: normalized.email!, notes: normalized.notes,
          sessionType: input.sessionType, priceMinor: offer.priceMinor, policySnapshot: offer.policyText, policyLanguage: offer.policyLanguage,
          policyAcceptedAt: now, mandatoryFloorSnapshot: offer.mandatoryFloorText, termsRevision: offer.professionalRevision,
          dataConsentSnapshot: offer.consentText, dataConsentVersion: offer.consentVersion, dataConsentLanguage: offer.consentLanguage, dataConsentAcceptedAt: now,
          status: "awaiting", ...deadlines, holdHoursSnapshot: settings.holdHours, createdAt: now, updatedAt: now,
          sessionStartsAtSnapshot: slot.startsAt, durationMinutesSnapshot: slot.durationMinutes, version: 1,
        }).returning();
        await deps.probe?.("afterBookingWrite", tx);
        const held = await tx.update(availabilitySlots).set({ state: "held", updatedAt: now })
          .where(and(eq(availabilitySlots.id, slot.id), eq(availabilitySlots.professionalId, professionalId), eq(availabilitySlots.state, "open"))).returning({ id: availabilitySlots.id });
        if (held.length !== 1) throw new AtomicWriteFailed();
        await deps.probe?.("afterSlotWrite", tx);
        await tx.update(bookingAttempts).set({ inputFingerprint: fingerprint, updatedAt: now }).where(eq(bookingAttempts.id, attempt.id));
        await deps.probe?.("afterAttemptWrite", tx);
        return { ok: true as const, booking: summary(booking) };
      }, deps.probe);
    } catch (error) {
      if (error instanceof RestartReplay) continue;
      const failure = postgresFailure(error);
      if (failure.code === "23505" && failure.constraint === "bookings_reference_key") continue;
      if (failure.code === "23505" && failure.constraint === "bookings_one_active_per_slot") return unavailable;
      if (error instanceof AtomicWriteFailed || ["40P01", "55P03", "57014", "40001"].includes(failure.code ?? "")) return retryable;
      throw error;
    }
  }
  return retryable;
}

/** Internal 006 persistence primitive. Its caller supplies already-resolved actor authority; no public endpoint. */
export async function persistLifecycle(db: AppDb, input: {
  bookingId: string; expectedVersion: number; actor: LifecycleInput["actor"];
  authorise: (booking: Readonly<Booking>) => boolean;
  event: Exclude<LifecycleEvent, { type: "reserve" }>; now: () => Date; probe?: WriteProbe;
}) {
  const [hint] = await db.select().from(bookings).where(eq(bookings.id, input.bookingId));
  if (!hint || !input.authorise(hint)) return denied;
  try {
    return await withProfessionalWriteLock(db, hint.professionalId, async (tx) => {
      const [slot] = hint.slotId ? await tx.select().from(availabilitySlots).where(and(eq(availabilitySlots.id, hint.slotId), eq(availabilitySlots.professionalId, hint.professionalId))).for("update") : [];
      const [booking] = await tx.select().from(bookings).where(eq(bookings.id, hint.id)).for("update");
      if (!booking || !input.authorise(booking)) return denied;
      if (!slot || booking.slotId !== slot.id) return stale;
      const now = input.now();
      const event = "now" in input.event ? { ...input.event, now } : input.event;
      const decision = decideLifecycle({ booking: { ...booking, slotId: slot.id, policyLanguage: booking.policyLanguage as "ar" | "en", dataConsentLanguage: booking.dataConsentLanguage as "ar" | "en" }, slot, activeOwnerBookingId: await activeOwner(tx, slot.id), expectedVersion: input.expectedVersion,
        actor: input.actor, authorised: true, event });
      await input.probe?.("afterRead", tx);
      if (!decision.ok) return decision;
      // Only the state machine's mutable fields can reach UPDATE. All accepted snapshots stay untouched.
      const patch = decision.bookingPatch;
      const changed = await tx.update(bookings).set({ status: decision.bookingStatus!, version: booking.version + 1, updatedAt: now,
        receiptUploadedAt: patch.receiptUploadedAt === undefined ? booking.receiptUploadedAt : patch.receiptUploadedAt,
        reviewDueAt: patch.reviewDueAt === undefined ? booking.reviewDueAt : patch.reviewDueAt,
        escalateAt: patch.escalateAt === undefined ? booking.escalateAt : patch.escalateAt,
        sessionLink: patch.sessionLink === undefined ? booking.sessionLink : patch.sessionLink,
      }).where(and(eq(bookings.id, booking.id), eq(bookings.version, input.expectedVersion), eq(bookings.status, booking.status), eq(bookings.slotId, slot.id))).returning({ id: bookings.id });
      if (changed.length !== 1) throw new AtomicWriteFailed();
      await input.probe?.("afterBookingWrite", tx);
      const moved = await tx.update(availabilitySlots).set({ state: decision.slotState, updatedAt: now })
        .where(and(eq(availabilitySlots.id, slot.id), eq(availabilitySlots.professionalId, booking.professionalId), eq(availabilitySlots.state, slot.state))).returning({ id: availabilitySlots.id });
      if (moved.length !== 1) throw new AtomicWriteFailed();
      await input.probe?.("afterSlotWrite", tx);
      return decision;
    }, input.probe);
  } catch (error) {
    if (error instanceof AtomicWriteFailed || ["40P01", "55P03", "57014", "40001"].includes(postgresFailure(error).code ?? "")) return retryable;
    throw error;
  }
}
