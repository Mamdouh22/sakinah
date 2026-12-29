import { randomInt, randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bookingAttempts, bookingContinuations, bookings, professionalAccounts } from "@/lib/db/schema";
import { createBookingHarness, EXCLUDED_MIGRATIONS, REVIEWED_MIGRATIONS, verifyReviewedManifest, type BookingHarness } from "./harness";
import { syntheticMobile } from "./fixtures";

const migrationText = async (file: string) => (await import("node:fs/promises")).readFile(resolve(process.cwd(), "drizzle", file), "utf8");
const syntheticOfferVersion = (priceMinor: number) => ({
  professionalRevision: 1,
  sessionType: "individual",
  priceMinor,
  policyText: "Synthetic professional policy",
  policyLanguage: "en",
  mandatoryFloorText: "Synthetic mandatory floor",
  mandatoryFloorVersion: "DRAFT-floor-1",
  consentText: "DRAFT synthetic consent",
  consentVersion: "DRAFT-1",
  consentLanguage: "en",
});

describe("T020 offline schema manifest", () => {
  it("loads the aligned Drizzle declarations without constructing a database client", () => {
    expect([professionalAccounts, bookings, bookingAttempts, bookingContinuations]).toHaveLength(4);
  });

  it("generates canonical, unique synthetic mobile numbers from a numeric sequence", () => {
    const mobiles = Array.from({ length: 100 }, (_, sequence) => syntheticMobile(sequence));
    expect(mobiles.every((mobile) => /^\+201[0125][0-9]{8}$/.test(mobile))).toBe(true);
    expect(new Set(mobiles).size).toBe(mobiles.length);
  });

  it("keeps each synthetic current offer explicitly present in its canonical version map", () => {
    const currentOfferId = randomUUID();
    const versions = { [currentOfferId]: syntheticOfferVersion(50000) };
    expect(Object.hasOwn(versions, currentOfferId)).toBe(true);
    expect(versions[currentOfferId]).toEqual({
      professionalRevision: 1,
      sessionType: "individual",
      priceMinor: 50000,
      policyText: "Synthetic professional policy",
      policyLanguage: "en",
      mandatoryFloorText: "Synthetic mandatory floor",
      mandatoryFloorVersion: "DRAFT-floor-1",
      consentText: "DRAFT synthetic consent",
      consentVersion: "DRAFT-1",
      consentLanguage: "en",
    });
  });

  it("preserves the Stage 1A baseline, appends only the four Stage 1B migrations, and keeps service exclusions", async () => {
    await verifyReviewedManifest();
    expect(REVIEWED_MIGRATIONS.map(({ idx }) => idx)).toEqual([0, 1, 4, 5, 6, 8, 9, 10, 11, 12, 13]);
    expect(EXCLUDED_MIGRATIONS).toEqual(["0002_cron_jobs.sql", "0003_purge_unconfirmed.sql", "0007_onboarding_cron.sql"]);
  });

  it("keeps the named active-slot index, column-specific SET NULL and booking-only migrations intact", async () => {
    const constraints = await migrationText("0013_booking_constraints.sql");
    expect(constraints).toMatch(/CREATE UNIQUE INDEX "bookings_one_active_per_slot" ON "bookings" \("slot_id"\) WHERE "status" IN \('awaiting', 'review', 'rejected', 'confirmed'\)/);
    expect(constraints).toContain("ON DELETE SET NULL (\"slot_id\")");
    expect(constraints).toContain("ON DELETE SET NULL (\"confirmation_token_id\")");
    expect(constraints).toContain("professional_booking_terms_revision_guard");
    expect(constraints).toContain("booking_attempt_immutable_offer_guard");
    expect(constraints).not.toMatch(/CREATE\s+EXTENSION|cron\.schedule|net\.http|vault\./i);
    for (const file of ["0010_professional_booking_settings.sql", "0011_bookings.sql", "0012_booking_attempts_continuations.sql", "0013_booking_constraints.sql"]) {
      expect(REVIEWED_MIGRATIONS.some((entry) => entry.file === file)).toBe(true);
    }
  });
});

const localPositive = process.env.SAKINAH_TEST_RUN_LOCAL_POSITIVE === "1";
describe.skipIf(!localPositive)("T020 local PostgreSQL schema invariants", () => {
  let harness: BookingHarness;
  let nextAccountMobile = 0;
  const injectedAt = new Date("2040-02-03T04:05:06.789Z");

  beforeAll(async () => {
    try { process.loadEnvFile(resolve(process.cwd(), ".env.local")); } catch { /* the guarded harness reports a missing named variable */ }
    harness = await createBookingHarness(process.env);
  }, 30_000);

  afterAll(async () => {
    if (harness) {
      const serverVersionNum = harness.identity.versionNum;
      await harness.close();
      console.log(`Stage 1B local schema result: ${JSON.stringify({ database: "sakinah_test", serverVersionNum, runSchemasCleaned: true })}`);
    }
  }, 30_000);

  async function account(role: "professional" | "client" | "admin" = "professional") {
    const id = randomUUID();
    const suffix = id.replaceAll("-", "").slice(0, 12);
    const mobile = syntheticMobile(nextAccountMobile++);
    await harness.sql`INSERT INTO users (id, email, email_confirmed_at, created_at) VALUES (${id}, ${`${suffix}@example.test`}, ${injectedAt}, ${injectedAt})`;
    await harness.sql`INSERT INTO profiles (id, full_name, email, mobile, role, preferred_language, terms_accepted_at, created_at, updated_at)
      VALUES (${id}, 'Synthetic Schema User', ${`${suffix}@example.test`}, ${mobile}, ${role}, 'en', ${injectedAt}, ${injectedAt}, ${injectedAt})`;
    return id;
  }

  async function professional() {
    const professionalId = await account("professional");
    const reviewerId = await account("admin");
    const applicationId = randomUUID();
    const decisionId = randomUUID();
    await harness.sql`INSERT INTO professional_applications (id, account_id, professional_type, status, current_version, created_at, decided_at, updated_at)
      VALUES (${applicationId}, ${professionalId}, 'therapist', 'approved', 1, ${injectedAt}, ${injectedAt}, ${injectedAt})`;
    await harness.sql`INSERT INTO application_versions (application_id, version_no, full_name, years_of_experience, specialty_codes, terms_accepted_at, submitted_at)
      VALUES (${applicationId}, 1, 'Synthetic Schema User', 1, ARRAY['individual_therapy'], ${injectedAt}, ${injectedAt})`;
    await harness.sql`INSERT INTO review_decisions (id, application_id, version_no, decision, identity_check, decided_by, decided_at)
      VALUES (${decisionId}, ${applicationId}, 1, 'approve', true, ${reviewerId}, ${injectedAt})`;
    await harness.sql`INSERT INTO professional_accounts (account_id, approval_decision_id, approved_at)
      VALUES (${professionalId}, ${decisionId}, ${injectedAt})`;
    return professionalId;
  }

  async function slot(professionalId: string, offsetHours = 120) {
    const id = randomUUID();
    const startsAt = new Date(injectedAt.getTime() + offsetHours * 3_600_000);
    await harness.sql`INSERT INTO availability_slots (id, professional_id, starts_at, duration_minutes, state, created_at, updated_at)
      VALUES (${id}, ${professionalId}, ${startsAt}, 60, 'open', ${injectedAt}, ${injectedAt})`;
    return { id, startsAt };
  }

  async function attempt(professionalId: string, slotId: string | null, overrides: { id?: string; capabilityHash?: string; offers?: Record<string, unknown>; inputFingerprint?: string | null } = {}) {
    const id = overrides.id ?? randomUUID();
    const currentOffer = Object.keys(overrides.offers ?? {})[0] ?? randomUUID();
    const offers = overrides.offers ?? { [currentOffer]: syntheticOfferVersion(50000) };
    if (!Object.hasOwn(offers, currentOffer)) throw new Error("Synthetic booking attempt must include its current offer version.");
    const offerParameter = harness.sql.json(offers);
    const offerShape = await harness.sql`SELECT jsonb_typeof(${offerParameter}::jsonb) AS offer_type, (${offerParameter}::jsonb ? ${currentOffer}) AS has_current_offer`;
    expect(offerShape[0]).toEqual({ offer_type: "object", has_current_offer: true });
    await harness.sql`INSERT INTO booking_attempts (id, capability_hash, professional_id, slot_id, original_slot_id, initiating_client_account_id, locale, offers, current_offer_id, input_fingerprint, created_at, updated_at)
      VALUES (${id}, ${overrides.capabilityHash ?? randomUUID()}, ${professionalId}, ${slotId}, ${slotId ?? randomUUID()}, NULL, 'en', ${offerParameter}::jsonb,
        ${currentOffer},
        ${overrides.inputFingerprint ?? null}, ${injectedAt}, ${injectedAt})`;
    return { id, offerId: currentOffer };
  }

  async function booking(professionalId: string, slotId: string, attemptId: string, overrides: Record<string, unknown> = {}) {
    const id = String(overrides.id ?? randomUUID());
    const selectedSlot = (await harness.sql`SELECT starts_at, duration_minutes FROM availability_slots WHERE id = ${slotId}`)[0];
    if (!selectedSlot) throw new Error("Synthetic booking must use an existing selected slot.");
    const startsAt = new Date(selectedSlot.starts_at);
    const duration = Number(selectedSlot.duration_minutes);
    const configuredHoldExpiresAt = new Date(injectedAt.getTime() + 24 * 3_600_000);
    const standardReviewDeadlineAt = new Date(startsAt.getTime() - 12 * 3_600_000);
    const referenceAlphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    const fields = {
      reference: `TH-${Array.from({ length: 5 }, () => referenceAlphabet[randomInt(referenceAlphabet.length)]).join("")}`,
      slotId,
      originalSlotId: slotId,
      clientAccountId: null as string | null,
      clientName: "Synthetic Client",
      clientEmail: `${randomUUID().slice(0, 8)}@example.test`,
      clientMobile: "+201012345678",
      sessionType: "individual",
      priceMinor: 50000,
      policySnapshot: "Synthetic professional policy",
      policyLanguage: "en",
      policyAcceptedAt: injectedAt,
      mandatoryFloorSnapshot: "Synthetic mandatory floor",
      termsRevision: 1,
      dataConsentSnapshot: "DRAFT synthetic consent",
      dataConsentVersion: "DRAFT-1",
      dataConsentLanguage: "en",
      dataConsentAcceptedAt: injectedAt,
      notes: null as string | null,
      status: "awaiting",
      noticeClass: "standard",
      holdHoursSnapshot: 24,
      configuredHoldExpiresAt,
      uploadCutoffAt: new Date(Math.min(configuredHoldExpiresAt.getTime(), standardReviewDeadlineAt.getTime())),
      standardReviewDeadlineAt,
      receiptUploadedAt: null as Date | null,
      reviewDueAt: null as Date | null,
      escalateAt: null as Date | null,
      startsAt,
      duration,
      sessionLink: null as string | null,
      version: 1,
      ...overrides,
    };
    await harness.sql`INSERT INTO bookings (id, reference, slot_id, professional_id, original_slot_id, client_account_id, client_name, client_email, client_mobile, session_type, price_minor, policy_snapshot, policy_language, policy_accepted_at, mandatory_floor_snapshot, terms_revision, data_consent_snapshot, data_consent_version, data_consent_language, data_consent_accepted_at, notes, status, notice_class, hold_hours_snapshot, created_at, updated_at, configured_hold_expires_at, upload_cutoff_at, standard_review_deadline_at, receipt_uploaded_at, review_due_at, escalate_at, session_starts_at_snapshot, duration_minutes_snapshot, session_link, version, attempt_id)
      VALUES (${id}, ${fields.reference}, ${fields.slotId}, ${professionalId}, ${fields.originalSlotId}, ${fields.clientAccountId}, ${fields.clientName}, ${fields.clientEmail}, ${fields.clientMobile}, ${fields.sessionType}, ${fields.priceMinor}, ${fields.policySnapshot}, ${fields.policyLanguage}, ${fields.policyAcceptedAt}, ${fields.mandatoryFloorSnapshot}, ${fields.termsRevision}, ${fields.dataConsentSnapshot}, ${fields.dataConsentVersion}, ${fields.dataConsentLanguage}, ${fields.dataConsentAcceptedAt}, ${fields.notes}, ${fields.status}, ${fields.noticeClass}, ${fields.holdHoursSnapshot}, ${injectedAt}, ${injectedAt}, ${fields.configuredHoldExpiresAt}, ${fields.uploadCutoffAt}, ${fields.standardReviewDeadlineAt}, ${fields.receiptUploadedAt}, ${fields.reviewDueAt}, ${fields.escalateAt}, ${fields.startsAt}, ${fields.duration}, ${fields.sessionLink}, ${fields.version}, ${attemptId})`;
    return id;
  }

  it("enforces professional settings defaults, partial handle uniqueness, whole-EGP prices and increasing revisions", async () => {
    const professionalId = await professional();
    const defaults = await harness.sql`SELECT hold_hours, accepts_short_notice, booking_terms_revision FROM professional_accounts WHERE account_id = ${professionalId}`;
    expect(defaults[0]).toEqual({ hold_hours: 24, accepts_short_notice: false, booking_terms_revision: 1 });
    await harness.sql`UPDATE professional_accounts SET handle = 'synthetic-pro', price_individual_minor = 50000, price_couple_minor = 100000, booking_terms_revision = 2 WHERE account_id = ${professionalId}`;
    await expect(harness.sql`UPDATE professional_accounts SET price_individual_minor = 50050 WHERE account_id = ${professionalId}`).rejects.toMatchObject({ code: "23514" });
    await expect(harness.sql`UPDATE professional_accounts SET handle = 'ab' WHERE account_id = ${professionalId}`).rejects.toMatchObject({ code: "23514", constraint_name: "professional_accounts_handle_check" });
    await expect(harness.sql`UPDATE professional_accounts SET gender = 'unknown' WHERE account_id = ${professionalId}`).rejects.toMatchObject({ code: "23514", constraint_name: "professional_accounts_gender_check" });
    await expect(harness.sql`UPDATE professional_accounts SET policy_en = 'Changed policy' WHERE account_id = ${professionalId}`).rejects.toMatchObject({ code: "23514" });
    await harness.sql`UPDATE professional_accounts SET policy_en = 'Changed policy', booking_terms_revision = 3 WHERE account_id = ${professionalId}`;
    await expect(harness.sql`UPDATE professional_accounts SET booking_terms_revision = 1 WHERE account_id = ${professionalId}`).rejects.toMatchObject({ code: "23514" });
    await expect(harness.sql`UPDATE professional_accounts SET price_couple_minor = 50050, booking_terms_revision = 4 WHERE account_id = ${professionalId}`).rejects.toMatchObject({ code: "23514", constraint_name: "professional_accounts_price_couple_minor_check" });
    await expect(harness.sql`UPDATE professional_accounts SET hold_hours = 73, booking_terms_revision = 4 WHERE account_id = ${professionalId}`).rejects.toMatchObject({ code: "23514", constraint_name: "professional_accounts_hold_hours_check" });
    const other = await professional();
    await expect(harness.sql`UPDATE professional_accounts SET handle = 'synthetic-pro' WHERE account_id = ${other}`).rejects.toMatchObject({ code: "23505" });
  });

  it("rejects invalid consent, price, notes, deadline, link and booking enums", async () => {
    const professionalId = await professional();
    const selected = await slot(professionalId);
    const attemptRow = await attempt(professionalId, selected.id);
    await expect(attempt(randomUUID(), selected.id)).rejects.toMatchObject({ code: "23503", constraint_name: "booking_attempts_professional_id_profiles_id_fk" });
    await expect(booking(professionalId, selected.id, attemptRow.id, { priceMinor: 50050 })).rejects.toMatchObject({ code: "23514" });
    await expect(booking(professionalId, selected.id, attemptRow.id, { clientAccountId: randomUUID() })).rejects.toMatchObject({ code: "23503", constraint_name: "bookings_client_account_id_profiles_id_fk" });
    await expect(booking(professionalId, selected.id, attemptRow.id, { dataConsentSnapshot: "   " })).rejects.toMatchObject({ code: "23514" });
    await expect(booking(professionalId, selected.id, attemptRow.id, { dataConsentVersion: "" })).rejects.toMatchObject({ code: "23514" });
    await expect(booking(professionalId, selected.id, attemptRow.id, { notes: "n".repeat(501) })).rejects.toMatchObject({ code: "23514" });
    await expect(booking(professionalId, selected.id, attemptRow.id, { uploadCutoffAt: injectedAt })).rejects.toMatchObject({ code: "23514" });
    await expect(booking(professionalId, selected.id, attemptRow.id, { status: "confirmed", sessionLink: "http://example.test/session" })).rejects.toMatchObject({ code: "23514" });
    await expect(booking(professionalId, selected.id, attemptRow.id, { sessionType: "group" })).rejects.toMatchObject({ code: "22P02" });
    const invalidSnapshots: Array<[Record<string, unknown>, string]> = [
      [{ reference: "TH-12345" }, "23514"],
      [{ policySnapshot: "   " }, "23514"],
      [{ policyLanguage: "fr" }, "23514"],
      [{ mandatoryFloorSnapshot: " " }, "23514"],
      [{ dataConsentLanguage: "fr" }, "23514"],
      [{ termsRevision: 0 }, "23514"],
      [{ holdHoursSnapshot: 73 }, "23514"],
      [{ duration: 121 }, "23514"],
      [{ version: 0 }, "23514"],
      [{ configuredHoldExpiresAt: injectedAt }, "23514"],
      [{ status: "awaiting", slotId: null }, "23514"],
      [{ noticeClass: "urgent" }, "22P02"],
      [{ status: "complete" }, "22P02"],
      [{ clientName: null }, "23502"],
      [{ policyAcceptedAt: null }, "23502"],
      [{ dataConsentAcceptedAt: null }, "23502"],
      [{ status: "confirmed", sessionLink: null }, "23514"],
    ];
    for (const [invalid, code] of invalidSnapshots) {
      const freshAttempt = await attempt(professionalId, selected.id);
      await expect(booking(professionalId, selected.id, freshAttempt.id, invalid)).rejects.toMatchObject({ code });
    }
    const validClientId = await account("client");
    const clientAttempt = await attempt(professionalId, selected.id);
    await expect(booking(professionalId, selected.id, clientAttempt.id, { clientAccountId: validClientId, status: "cancelled" })).resolves.toBeTruthy();
    await expect(booking(professionalId, selected.id, attemptRow.id, { status: "cancelled" })).resolves.toBeTruthy();
  });

  it("enforces one active slot owner, permits terminal history, and rejects a mismatched slot owner", async () => {
    const firstProfessional = await professional();
    const secondProfessional = await professional();
    const firstSlot = await slot(firstProfessional);
    const secondSlot = await slot(secondProfessional);
    const firstAttempt = await attempt(firstProfessional, firstSlot.id);
    await booking(firstProfessional, firstSlot.id, firstAttempt.id);
    const duplicateAttempt = await attempt(firstProfessional, firstSlot.id);
    await expect(booking(firstProfessional, firstSlot.id, duplicateAttempt.id)).rejects.toMatchObject({ code: "23505", constraint_name: "bookings_one_active_per_slot" });
    const historyAttempt = await attempt(firstProfessional, firstSlot.id);
    const historyId = await booking(firstProfessional, firstSlot.id, historyAttempt.id, { status: "cancelled" });
    const contextId = randomUUID();
    await harness.sql`INSERT INTO booking_continuations (id, secret_hash, attempt_id, booking_id, locale, created_at, updated_at)
      VALUES (${contextId}, ${randomUUID()}, ${historyAttempt.id}, ${historyId}, 'en', ${injectedAt}, ${injectedAt})`;
    const unrelatedAttempt = await attempt(firstProfessional, firstSlot.id);
    await expect(harness.sql`INSERT INTO booking_continuations (id, secret_hash, attempt_id, booking_id, locale, created_at, updated_at)
      VALUES (${randomUUID()}, ${randomUUID()}, ${unrelatedAttempt.id}, ${historyId}, 'en', ${injectedAt}, ${injectedAt})`).rejects.toMatchObject({ code: "23503", constraint_name: "booking_continuations_exact_booking_attempt_fkey" });
    await expect(harness.sql`DELETE FROM bookings WHERE id = ${historyId}`).rejects.toMatchObject({
      code: "23001",
      constraint_name: "booking_continuations_exact_booking_attempt_fkey",
    });
    const [retainedBooking] = await harness.sql`SELECT id, attempt_id FROM bookings WHERE id = ${historyId}`;
    const [retainedContinuation] = await harness.sql`SELECT id, booking_id, attempt_id FROM booking_continuations WHERE id = ${contextId}`;
    expect(retainedBooking).toEqual({ id: historyId, attempt_id: historyAttempt.id });
    expect(retainedContinuation).toEqual({ id: contextId, booking_id: historyId, attempt_id: historyAttempt.id });

    const independentlyRestrictedAttempt = await attempt(firstProfessional, firstSlot.id);
    const attemptContinuationId = randomUUID();
    await harness.sql`INSERT INTO booking_continuations (id, secret_hash, attempt_id, locale, created_at, updated_at)
      VALUES (${attemptContinuationId}, ${randomUUID()}, ${independentlyRestrictedAttempt.id}, 'en', ${injectedAt}, ${injectedAt})`;
    await expect(harness.sql`DELETE FROM booking_attempts WHERE id = ${independentlyRestrictedAttempt.id}`).rejects.toMatchObject({
      code: "23001",
      constraint_name: "booking_continuations_attempt_id_booking_attempts_id_fk",
    });
    const [retainedAttempt] = await harness.sql`SELECT id FROM booking_attempts WHERE id = ${independentlyRestrictedAttempt.id}`;
    const [retainedAttemptContinuation] = await harness.sql`SELECT id, booking_id, attempt_id FROM booking_continuations WHERE id = ${attemptContinuationId}`;
    expect(retainedAttempt).toEqual({ id: independentlyRestrictedAttempt.id });
    expect(retainedAttemptContinuation).toEqual({ id: attemptContinuationId, booking_id: null, attempt_id: independentlyRestrictedAttempt.id });
    const duplicateAttemptSlot = await slot(firstProfessional, 200);
    await expect(booking(firstProfessional, duplicateAttemptSlot.id, historyAttempt.id, { status: "cancelled" })).rejects.toMatchObject({ code: "23505", constraint_name: "bookings_attempt_id_key" });
    const reusableSlot = await slot(firstProfessional, 180);
    const terminalAttempt = await attempt(firstProfessional, reusableSlot.id);
    const terminalBookingId = await booking(firstProfessional, reusableSlot.id, terminalAttempt.id, { status: "cancelled" });
    const activeBeforeReuse = await harness.sql`SELECT id FROM bookings WHERE slot_id = ${reusableSlot.id} AND status IN ('awaiting', 'review', 'rejected', 'confirmed')`;
    expect(activeBeforeReuse).toEqual([]);
    const releasedAttempt = await attempt(firstProfessional, reusableSlot.id);
    const releasedBookingId = await booking(firstProfessional, reusableSlot.id, releasedAttempt.id);
    const retainedTerminal = await harness.sql`SELECT id, status FROM bookings WHERE id = ${terminalBookingId}`;
    const activeAfterReuse = await harness.sql`SELECT id, attempt_id, status FROM bookings WHERE slot_id = ${reusableSlot.id} AND status IN ('awaiting', 'review', 'rejected', 'confirmed')`;
    expect(retainedTerminal).toEqual([{ id: terminalBookingId, status: "cancelled" }]);
    expect(activeAfterReuse).toEqual([{ id: releasedBookingId, attempt_id: releasedAttempt.id, status: "awaiting" }]);
    for (const [status, offset] of [["review", 250], ["rejected", 300], ["confirmed", 350]] as const) {
      const statusSlot = await slot(firstProfessional, offset);
      const ownerAttempt = await attempt(firstProfessional, statusSlot.id);
      await booking(firstProfessional, statusSlot.id, ownerAttempt.id, { status, ...(status === "confirmed" ? { sessionLink: "https://session.example.test/room" } : {}) });
      const competingAttempt = await attempt(firstProfessional, statusSlot.id);
      await expect(booking(firstProfessional, statusSlot.id, competingAttempt.id)).rejects.toMatchObject({ code: "23505", constraint_name: "bookings_one_active_per_slot" });
    }
    const wrongOwnerAttempt = await attempt(firstProfessional, secondSlot.id);
    await expect(booking(firstProfessional, secondSlot.id, wrongOwnerAttempt.id)).rejects.toMatchObject({ code: "23503", constraint_name: "bookings_slot_professional_fkey" });
  });

  it("preserves append-only offers/fingerprints and exact unique token/account continuation bindings", async () => {
    const professionalId = await professional();
    const selected = await slot(professionalId);
    const offerId = randomUUID();
    const anotherOfferId = randomUUID();
    const attemptRow = await attempt(professionalId, selected.id, { offers: { [offerId]: syntheticOfferVersion(50000) } });
    await harness.sql`UPDATE booking_attempts SET offers = offers || ${harness.sql.json({ [anotherOfferId]: syntheticOfferVersion(60000) })}::jsonb, current_offer_id = ${anotherOfferId} WHERE id = ${attemptRow.id}`;
    await expect(harness.sql`UPDATE booking_attempts SET offers = jsonb_set(offers, ARRAY[${offerId}], '{"priceMinor":51000}'::jsonb) WHERE id = ${attemptRow.id}`).rejects.toMatchObject({ code: "23514" });
    await harness.sql`UPDATE booking_attempts SET input_fingerprint = 'accepted-fingerprint' WHERE id = ${attemptRow.id}`;
    await expect(harness.sql`UPDATE booking_attempts SET input_fingerprint = 'changed-fingerprint' WHERE id = ${attemptRow.id}`).rejects.toMatchObject({ code: "23514" });
    await expect(attempt(professionalId, selected.id, { capabilityHash: (await harness.sql`SELECT capability_hash FROM booking_attempts WHERE id = ${attemptRow.id}`)[0].capability_hash })).rejects.toMatchObject({ code: "23505" });

    const signupId = await account("client");
    const tokenId = randomUUID();
    await harness.sql`INSERT INTO account_tokens (id, account_id, purpose, token_hash, expires_at, created_at) VALUES (${tokenId}, ${signupId}, 'confirm_email', ${randomUUID()}, ${new Date(injectedAt.getTime() + 3_600_000)}, ${injectedAt})`;
    const continuationId = randomUUID();
    await harness.sql`INSERT INTO booking_continuations (id, secret_hash, attempt_id, locale, signup_account_id, confirmation_token_id, created_at, updated_at)
      VALUES (${continuationId}, ${randomUUID()}, ${attemptRow.id}, 'en', ${signupId}, ${tokenId}, ${injectedAt}, ${injectedAt})`;
    const wrongAccountId = await account("client");
    const wrongBindingTokenId = randomUUID();
    await harness.sql`INSERT INTO account_tokens (id, account_id, purpose, token_hash, expires_at, created_at) VALUES (${wrongBindingTokenId}, ${signupId}, 'confirm_email', ${randomUUID()}, ${new Date(injectedAt.getTime() + 3_600_000)}, ${injectedAt})`;
    await expect(harness.sql`INSERT INTO booking_continuations (id, secret_hash, attempt_id, locale, signup_account_id, confirmation_token_id, created_at, updated_at)
      VALUES (${randomUUID()}, ${randomUUID()}, ${attemptRow.id}, 'en', ${wrongAccountId}, ${wrongBindingTokenId}, ${injectedAt}, ${injectedAt})`).rejects.toMatchObject({ code: "23503", constraint_name: "booking_continuations_exact_token_account_fkey" });
    await expect(harness.sql`INSERT INTO booking_continuations (id, secret_hash, attempt_id, locale, signup_account_id, confirmation_token_id, created_at, updated_at)
      VALUES (${randomUUID()}, ${randomUUID()}, ${attemptRow.id}, 'en', ${signupId}, ${tokenId}, ${injectedAt}, ${injectedAt})`).rejects.toMatchObject({ code: "23505", constraint_name: "booking_continuations_confirmation_token_id_key" });
    await harness.sql`DELETE FROM account_tokens WHERE id = ${tokenId}`;
    const unbound = await harness.sql`SELECT signup_account_id, confirmation_token_id FROM booking_continuations WHERE id = ${continuationId}`;
    expect(unbound[0]).toEqual({ signup_account_id: signupId, confirmation_token_id: null });
    await harness.sql`DELETE FROM profiles WHERE id = ${signupId}`;
    const accountDeleted = await harness.sql`SELECT signup_account_id, confirmation_token_id FROM booking_continuations WHERE id = ${continuationId}`;
    expect(accountDeleted[0]).toEqual({ signup_account_id: null, confirmation_token_id: null });
  });

  it("uses the injected clock and rolls back direct synthetic fixture writes", async () => {
    const professionalId = await professional();
    const selected = await slot(professionalId);
    const attemptRow = await attempt(professionalId, selected.id);
    const stored = await harness.sql`SELECT created_at, updated_at, now() AS database_now FROM booking_attempts WHERE id = ${attemptRow.id}`;
    expect(new Date(stored[0].created_at).toISOString()).toBe(injectedAt.toISOString());
    expect(new Date(stored[0].updated_at).toISOString()).toBe(injectedAt.toISOString());
    expect(new Date(stored[0].database_now).toISOString()).not.toBe(injectedAt.toISOString());
    const bookingId = await booking(professionalId, selected.id, attemptRow.id);
    const storedBooking = await harness.sql`SELECT created_at, updated_at, policy_accepted_at, data_consent_accepted_at, now() AS database_now FROM bookings WHERE id = ${bookingId}`;
    expect(new Date(storedBooking[0].created_at).toISOString()).toBe(injectedAt.toISOString());
    expect(new Date(storedBooking[0].updated_at).toISOString()).toBe(injectedAt.toISOString());
    expect(new Date(storedBooking[0].policy_accepted_at).toISOString()).toBe(injectedAt.toISOString());
    expect(new Date(storedBooking[0].data_consent_accepted_at).toISOString()).toBe(injectedAt.toISOString());
    expect(new Date(storedBooking[0].database_now).toISOString()).not.toBe(injectedAt.toISOString());
    const rollbackId = randomUUID();
    const rollbackOfferId = randomUUID();
    const rollbackOffers = { [rollbackOfferId]: syntheticOfferVersion(50000) };
    await harness.sql.begin(async (tx) => {
      await tx`INSERT INTO booking_attempts (id, capability_hash, professional_id, original_slot_id, locale, offers, current_offer_id, created_at, updated_at)
        VALUES (${rollbackId}, ${randomUUID()}, ${professionalId}, ${randomUUID()}, 'en', ${tx.json(rollbackOffers)}::jsonb,
          ${rollbackOfferId}, ${injectedAt}, ${injectedAt})`;
      throw new Error("intentional synthetic rollback");
    }).catch(() => {});
    const rolledBack = await harness.sql`SELECT id FROM booking_attempts WHERE id = ${rollbackId}`;
    expect(rolledBack).toHaveLength(0);
  });

  it("allows terminal slot deletion with immutable snapshots and blocks active deletion even after slot state corruption", async () => {
    const professionalId = await professional();
    const terminalSlot = await slot(professionalId);
    const terminalAttempt = await attempt(professionalId, terminalSlot.id);
    const terminalId = await booking(professionalId, terminalSlot.id, terminalAttempt.id, { status: "expired" });
    const before = (await harness.sql`SELECT original_slot_id, session_starts_at_snapshot, duration_minutes_snapshot, status FROM bookings WHERE id = ${terminalId}`)[0];
    await harness.sql`DELETE FROM availability_slots WHERE id = ${terminalSlot.id}`;
    const after = (await harness.sql`SELECT slot_id, original_slot_id, session_starts_at_snapshot, duration_minutes_snapshot, status FROM bookings WHERE id = ${terminalId}`)[0];
    expect(after.slot_id).toBeNull();
    expect(after.original_slot_id).toBe(before.original_slot_id);
    expect(after.session_starts_at_snapshot).toEqual(before.session_starts_at_snapshot);
    expect(after.duration_minutes_snapshot).toBe(before.duration_minutes_snapshot);
    expect(after.status).toBe("expired");
    const attemptAfterDelete = (await harness.sql`SELECT slot_id, original_slot_id FROM booking_attempts WHERE id = ${terminalAttempt.id}`)[0];
    expect(attemptAfterDelete).toEqual({ slot_id: null, original_slot_id: terminalSlot.id });

    const activeSlot = await slot(professionalId, 144);
    const activeAttempt = await attempt(professionalId, activeSlot.id);
    await booking(professionalId, activeSlot.id, activeAttempt.id);
    await harness.sql`UPDATE availability_slots SET state = 'blocked' WHERE id = ${activeSlot.id}`;
    await expect(harness.sql`DELETE FROM availability_slots WHERE id = ${activeSlot.id}`).rejects.toMatchObject({ code: "23514", constraint_name: "bookings_active_slot_required_check" });
  });
});
