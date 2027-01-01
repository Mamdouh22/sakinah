import { randomInt, randomUUID } from "node:crypto";
import type { BookingHarness } from "./harness";
import { createAppDb } from "@/lib/db/postgres-js";
import { createBookingOffer } from "@/lib/booking/terms";
import type { ReservationDeps, ReserveInput } from "@/lib/booking/repo";

export const RESERVATION_NOW = new Date("2027-01-11T16:00:00.123Z");
export const RESERVATION_START = new Date("2027-01-12T12:00:00Z");
export const syntheticTerms = {
  mandatoryFloor: { text: "Synthetic mandatory floor", version: "DRAFT-floor-1" },
  consent: { text: "Synthetic DRAFT consent", version: "DRAFT-consent-1", language: "en" as const, approved: false },
  production: false,
};
export const bookingDb = createAppDb;
// Chromium files share one run schema, while each worker loads its own module instance.
let mobileSequence = 500_000 + Number(process.env.TEST_WORKER_INDEX ?? 0) * 10_000;

/** Complete approved professional fixture, using the same canonical schema pattern as T020. */
export async function reservationFixture(h: BookingHarness, options: { verified?: boolean; beforePaymentMigration?: boolean } = {}) {
  const professionalId = randomUUID(), reviewerId = randomUUID(), applicationId = randomUUID(), decisionId = randomUUID();
  for (const [id, role] of [[professionalId, "professional"], [reviewerId, "admin"]]) {
    await h.sql`insert into users (id, email, email_confirmed_at, created_at) values (${id}, ${`${id}@example.test`}, ${RESERVATION_NOW}, ${RESERVATION_NOW})`;
    await h.sql`insert into profiles (id, full_name, email, mobile, role, preferred_language, terms_accepted_at, created_at, updated_at)
      values (${id}, 'Synthetic User', ${`${id}@example.test`}, ${syntheticMobile(mobileSequence++)}, ${role}::account_role, 'en', ${RESERVATION_NOW}, ${RESERVATION_NOW}, ${RESERVATION_NOW})`;
  }
  await h.sql`insert into professional_applications (id, account_id, professional_type, status, current_version, created_at, decided_at, updated_at)
    values (${applicationId}, ${professionalId}, 'therapist', 'approved', 1, ${RESERVATION_NOW}, ${RESERVATION_NOW}, ${RESERVATION_NOW})`;
  await h.sql`insert into application_versions (application_id, version_no, full_name, years_of_experience, specialty_codes, licence_number, terms_accepted_at, submitted_at)
    values (${applicationId}, 1, 'Synthetic User', 1, ARRAY['individual_therapy'], ${options.verified ? "PSY-12345" : null}, ${RESERVATION_NOW}, ${RESERVATION_NOW})`;
  await h.sql`insert into review_decisions (id, application_id, version_no, decision, identity_check, licence_check, decided_by, decided_at)
    values (${decisionId}, ${applicationId}, 1, 'approve', true, ${options.verified ? true : null}, ${reviewerId}, ${RESERVATION_NOW})`;
  await h.sql`insert into professional_accounts (account_id, approval_decision_id, approved_at, price_individual_minor, price_couple_minor, policy_en)
    values (${professionalId}, ${decisionId}, ${RESERVATION_NOW}, 50000, 90000, 'Synthetic policy')`;
  // Historical migration fixtures run before 0015 creates the payment columns.
  if (!options.beforePaymentMigration) {
    await h.sql`update professional_accounts set instapay_address='synthetic@instapay' where account_id=${professionalId}`;
  }
  const slotId = await syntheticReservationSlot(h, professionalId);
  return { professionalId, reviewerId, applicationId, decisionId, slotId, ...await reservationAttempt(h, professionalId, slotId) };
}

/** Wrong-actor fixtures for future editor authority checks; no professional approval is fabricated. */
export async function syntheticEditorActor(h: BookingHarness, role: "client" | "applicant" | "rejected" | "admin") {
  const id = randomUUID();
  await h.sql`insert into users (id, email, email_confirmed_at, created_at)
    values (${id}, ${`${id}@example.test`}, ${RESERVATION_NOW}, ${RESERVATION_NOW})`;
  await h.sql`insert into profiles (id, full_name, email, mobile, role, preferred_language, terms_accepted_at, created_at, updated_at)
    values (${id}, 'Synthetic Editor Actor', ${`${id}@example.test`}, ${syntheticMobile(mobileSequence++)}, ${role}::account_role, 'en', ${RESERVATION_NOW}, ${RESERVATION_NOW}, ${RESERVATION_NOW})`;
  return { id, role };
}
export async function syntheticReservationSlot(h: BookingHarness, professionalId: string, startsAt = RESERVATION_START, state: "open" | "held" | "confirmed" = "open") {
  const slotId = randomUUID();
  await h.sql`insert into availability_slots (id, professional_id, starts_at, duration_minutes, state, created_at, updated_at)
    values (${slotId}, ${professionalId}, ${startsAt}, 60, ${state}::slot_state, ${RESERVATION_NOW}, ${RESERVATION_NOW})`;
  return slotId;
}
export async function reservationAttempt(h: BookingHarness, professionalId: string, slotId: string) {
  const attemptId = randomUUID(), capabilityHash = randomUUID(), offerId = randomUUID();
  const result = createBookingOffer({ ...syntheticTerms, locale: "en", sessionType: "individual",
    settings: { priceIndividualMinor: 50000, priceCoupleMinor: 90000, holdHours: 24, policyAr: null, policyEn: "Synthetic policy", revision: 1 } }, offerId);
  if (!result.ok) throw new Error("Invalid synthetic offer");
  await h.sql`insert into booking_attempts (id, capability_hash, professional_id, slot_id, original_slot_id, locale, offers, current_offer_id, created_at, updated_at)
    values (${attemptId}, ${capabilityHash}, ${professionalId}, ${slotId}, ${slotId}, 'en', ${h.sql.json({ [offerId]: result.offer })}::jsonb, ${offerId}, ${RESERVATION_NOW}, ${RESERVATION_NOW})`;
  const input: ReserveInput = { attemptId, sessionType: "individual", acceptedOfferId: offerId, contact: { name: "Synthetic Client", email: "client@example.test", mobile: "+201012345678" },
    notes: "Private synthetic note", policyAccepted: true, dataProcessingConsent: true };
  const deps: ReservationDeps = { db: bookingDb(h.sql), authority: { kind: "guest", capabilityHash }, now: () => RESERVATION_NOW, terms: syntheticTerms };
  return { input, deps, offer: result.offer };
}

/** Deterministic synthetic Egyptian mobile for a zero-based sequence number. */
export function syntheticMobile(sequence: number): string {
  if (!Number.isSafeInteger(sequence) || sequence < 0 || sequence > 99_999_999) {
    throw new RangeError("Synthetic mobile sequence is outside the supported range.");
  }
  return `+2010${String(sequence).padStart(8, "0")}`;
}

/** Synthetic account fixture whose auth identity and profile FK stay inside this harness's two run schemas. */
export async function createSyntheticProfessional(harness: BookingHarness): Promise<string> {
  const id = randomUUID();
  await harness.sql`insert into users (id, email, email_confirmed_at) values (${id}, ${`${id}@example.test`}, now())`;
  let tail = "";
  for (let i = 0; i < 8; i++) tail += randomInt(10).toString();
  await harness.sql`insert into profiles (id, full_name, email, mobile, role, preferred_language, terms_accepted_at)
    values (${id}, 'Synthetic Professional', ${`${id}@example.test`}, ${`+2010${tail}`}, 'professional', 'en', now())`;
  return id;
}
