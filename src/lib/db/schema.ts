import { boolean, check, date, foreignKey, index, integer, jsonb, pgEnum, pgTable, primaryKey, smallint, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { pgSchema } from "drizzle-orm/pg-core";

const testAuthSchema = process.env.SAKINAH_TEST_MODE === "1" ? process.env.SAKINAH_TEST_AUTH_SCHEMA ?? "" : "auth";
if (process.env.SAKINAH_TEST_MODE === "1" && !/^sakinah_auth_[a-f0-9]{16}$/.test(testAuthSchema)) throw new Error("Test schema mapping rejected: auth schema is not run-owned.");
export const authUsers = pgSchema(testAuthSchema).table("users", {
  id: uuid("id").primaryKey(),
  email: text("email"),
  emailConfirmedAt: timestamp("email_confirmed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});

/**
 * The four tables of the accounts slice. Follows specs/002-accounts-sign-in/data-model.md exactly.
 * No table has a password or any other credential column (FR-019): credentials live with Supabase Auth.
 *
 * Rules that are easier to read as SQL are written by hand in drizzle/0001_constraints_rls.sql
 * (row security on every table, the mobile pattern check, the unique index on lower(email),
 * the index on app_sessions.account_id, the language check). The scheduled jobs are in drizzle/0002_cron_jobs.sql.
 */

/** data-model.md, "Account role". Public sign-up writes `client` only; `admin` only by the owner's script. `applicant` and `rejected` were added by slice 003 (drizzle/0004). */
export const accountRole = pgEnum("account_role", ["client", "professional", "admin", "applicant", "rejected"]);

/** data-model.md, `account_tokens.purpose`. */
export const tokenPurpose = pgEnum("token_purpose", ["confirm_email", "reset_password"]);

/** data-model.md, `profiles`: one row per person. `id` is also the Supabase user id. */
export const profiles = pgTable("profiles", {
  id: uuid("id")
    .primaryKey()
    .references(() => authUsers.id, { onDelete: "cascade" }),
  fullName: text("full_name").notNull(),
  /** Stored lowercase and trimmed. Unique on the lowercase value (index in 0001_constraints_rls.sql). */
  email: text("email").notNull(),
  /** Normalised +201XXXXXXXXX only. Unique; the pattern check is in 0001_constraints_rls.sql. Never verified. */
  mobile: text("mobile").notNull().unique("profiles_mobile_key"),
  /** No default: code paths that take input must always say the role. */
  role: accountRole("role").notNull(),
  /** `ar` or `en` (check in 0001_constraints_rls.sql). */
  preferredLanguage: text("preferred_language").notNull(),
  termsAcceptedAt: timestamp("terms_accepted_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** data-model.md, `account_tokens`: single-use links. Only the SHA-256 hash of the token is stored. */
export const accountTokens = pgTable("account_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  purpose: tokenPurpose("purpose").notNull(),
  tokenHash: text("token_hash").notNull().unique("account_tokens_token_hash_key"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("account_tokens_id_account_id_unique").on(table.id, table.accountId)]);

/** data-model.md, `app_sessions`: the session rules. `id` is the Supabase session id. */
export const appSessions = pgTable("app_sessions", {
  id: uuid("id").primaryKey(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  /** The tick box. Ignored for admin. */
  keepSignedIn: boolean("keep_signed_in").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
});

/** data-model.md, `rate_limits`: counters keyed by a keyed hash. No readable account, email, mobile or address. */
export const rateLimits = pgTable(
  "rate_limits",
  {
    bucket: text("bucket").notNull(),
    keyHash: text("key_hash").notNull(),
    failures: integer("failures").notNull().default(0),
    windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull(),
    blockedUntil: timestamp("blocked_until", { withTimezone: true }),
  },
  (table) => [primaryKey({ name: "rate_limits_pkey", columns: [table.bucket, table.keyHash] })],
);

// ---------------------------------------------------------------------------------------------------------------------
// Slice 003, professional onboarding. Follows specs/003-professional-onboarding/data-model.md.
// Check constraints, partial unique indexes, the append-only and file-queue triggers, and row security (on, no policies)
// for all eight tables are written by hand in drizzle/0006_onboarding_constraints_rls.sql.
// ---------------------------------------------------------------------------------------------------------------------

export const professionalType = pgEnum("professional_type", ["therapist", "psychiatrist"]);
export const applicationStatus = pgEnum("application_status", ["awaiting_email", "under_review", "needs_info", "rejected", "approved"]);
export const documentKind = pgEnum("document_kind", ["identity", "certificate"]);
export const reviewDecisionValue = pgEnum("review_decision", ["approve", "needs_info", "reject"]);
export const notificationEvent = pgEnum("notification_event", ["application_ready", "application_approved", "application_needs_info", "application_rejected"]);
export const notificationStatus = pgEnum("notification_status", ["queued", "sent", "failed"]);

/** data-model.md, `professional_applications`: one row per attempt by one account. The id is minted before the row exists. */
export const professionalApplications = pgTable(
  "professional_applications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    professionalType: professionalType("professional_type").notNull(),
    status: applicationStatus("status").notNull(),
    currentVersion: integer("current_version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** Set when the status first becomes under_review. The one-working-day answer time counts from here. */
    reviewableAt: timestamp("reviewable_at", { withTimezone: true }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("professional_applications_account_id_idx").on(table.accountId),
    index("professional_applications_status_reviewable_at_idx").on(table.status, table.reviewableAt),
  ],
);

/** data-model.md, `application_versions`: the details as they stood at one submission. */
export const applicationVersions = pgTable(
  "application_versions",
  {
    applicationId: uuid("application_id")
      .notNull()
      .references(() => professionalApplications.id, { onDelete: "cascade" }),
    versionNo: integer("version_no").notNull(),
    fullName: text("full_name").notNull(),
    yearsOfExperience: smallint("years_of_experience").notNull(),
    specialtyCodes: text("specialty_codes").array().notNull(),
    /** Optional. Stored upper case. Never in logs or emails. */
    licenceNumber: text("licence_number"),
    termsAcceptedAt: timestamp("terms_accepted_at", { withTimezone: true }).notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull(),
  },
  (table) => [primaryKey({ name: "application_versions_pkey", columns: [table.applicationId, table.versionNo] })],
);

/** data-model.md, `application_documents`. No file name is stored. */
export const applicationDocuments = pgTable(
  "application_documents",
  {
    /** The same id as the pending upload it came from; also the last part of the storage path. */
    id: uuid("id").primaryKey(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => professionalApplications.id, { onDelete: "cascade" }),
    kind: documentKind("kind").notNull(),
    /** applications/<application_id>/<id>. Unique (index in 0006). */
    storagePath: text("storage_path").notNull(),
    /** The type found by reading the file, never the one the browser sent. */
    contentType: text("content_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    addedInVersion: integer("added_in_version").notNull(),
    /** Set when a later version replaces or drops it. Current documents have this null. */
    removedInVersion: integer("removed_in_version"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("application_documents_application_id_idx").on(table.applicationId)],
);

/** data-model.md, `review_decisions`: append-only (a trigger in 0006 refuses any update). */
export const reviewDecisions = pgTable(
  "review_decisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationId: uuid("application_id").notNull(),
    versionNo: integer("version_no").notNull(),
    decision: reviewDecisionValue("decision").notNull(),
    reason: text("reason"),
    identityCheck: boolean("identity_check").notNull(),
    /** Null when the version has no licence number. */
    licenceCheck: boolean("licence_check"),
    decidedBy: uuid("decided_by")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    foreignKey({ name: "review_decisions_version_fkey", columns: [table.applicationId, table.versionNo], foreignColumns: [applicationVersions.applicationId, applicationVersions.versionNo] }).onDelete("cascade"),
  ],
);

/** data-model.md, `professional_accounts`: one row per approved professional. The badge is not stored. */
export const professionalAccounts = pgTable("professional_accounts", {
  accountId: uuid("account_id")
    .primaryKey()
    .references(() => profiles.id, { onDelete: "cascade" }),
  approvalDecisionId: uuid("approval_decision_id")
    .notNull()
    .references(() => reviewDecisions.id),
  approvedAt: timestamp("approved_at", { withTimezone: true }).notNull(),
  suspendedAt: timestamp("suspended_at", { withTimezone: true }),
  licenceRevokedAt: timestamp("licence_revoked_at", { withTimezone: true }),
  /** Null until a professional chooses a canonical lowercase public handle. */
  handle: text("handle"),
  /** Slice 006 editor data; null uses the genuine approved version until first save. */
  publicDisplayName: text("public_display_name"),
  yearsOfExperience: smallint("years_of_experience"),
  editorVersion: integer("editor_version").notNull().default(0),
  bio: text("bio"),
  gender: text("gender"),
  priceIndividualMinor: integer("price_individual_minor"),
  priceCoupleMinor: integer("price_couple_minor"),
  instapayAddress: text("instapay_address"),
  vodafoneCashNumber: text("vodafone_cash_number"),
  holdHours: smallint("hold_hours").notNull().default(24),
  acceptsShortNotice: boolean("accepts_short_notice").notNull().default(false),
  policyAr: text("policy_ar"),
  policyEn: text("policy_en"),
  bookingTermsRevision: integer("booking_terms_revision").notNull().default(1),
}, (table) => [
  uniqueIndex("professional_accounts_handle_unique").on(table.handle).where(sql`${table.handle} IS NOT NULL`),
  check("professional_accounts_handle_check", sql`${table.handle} IS NULL OR ${table.handle} ~ '^[a-z0-9._-]{3,30}$'`),
  check("professional_accounts_gender_check", sql`${table.gender} IS NULL OR ${table.gender} IN ('male', 'female')`),
  check("professional_accounts_price_individual_minor_check", sql`${table.priceIndividualMinor} IS NULL OR (${table.priceIndividualMinor} BETWEEN 5000 AND 500000 AND ${table.priceIndividualMinor} % 100 = 0)`),
  check("professional_accounts_price_couple_minor_check", sql`${table.priceCoupleMinor} IS NULL OR (${table.priceCoupleMinor} BETWEEN 5000 AND 500000 AND ${table.priceCoupleMinor} % 100 = 0)`),
  check("professional_accounts_hold_hours_check", sql`${table.holdHours} BETWEEN 1 AND 72`),
  check("professional_accounts_booking_terms_revision_check", sql`${table.bookingTermsRevision} > 0`),
]);

/** data-model.md, `pending_uploads`: a stored file that no submitted application owns yet. */
export const pendingUploads = pgTable(
  "pending_uploads",
  {
    /** Becomes the document id. */
    id: uuid("id").primaryKey().defaultRandom(),
    /** Minted by the form with its first file. Not a foreign key: the application may not exist yet. */
    applicationId: uuid("application_id").notNull(),
    /** Set when uploaded by a signed-in applicant; null for a visitor. */
    accountId: uuid("account_id"),
    kind: documentKind("kind").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("pending_uploads_expires_at_idx").on(table.expiresAt)],
);

/** data-model.md, `notification_records`: one email per (event, application, version). Stores no address, reason or number. */
export const notificationRecords = pgTable("notification_records", {
  id: uuid("id").primaryKey().defaultRandom(),
  event: notificationEvent("event").notNull(),
  applicationId: uuid("application_id")
    .notNull()
    .references(() => professionalApplications.id, { onDelete: "cascade" }),
  versionNo: integer("version_no").notNull(),
  status: notificationStatus("status").notNull().default("queued"),
  /** A short code, never the provider's message or the address. */
  failureCode: text("failure_code"),
  /** ar or en. */
  language: text("language").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
});

/** data-model.md, `storage_deletions`: the outbox for removing stored files. */
export const storageDeletions = pgTable("storage_deletions", {
  id: uuid("id").primaryKey().defaultRandom(),
  storagePath: text("storage_path").notNull(),
  queuedAt: timestamp("queued_at", { withTimezone: true }).notNull().defaultNow(),
  attempts: integer("attempts").notNull().default(0),
});

export type ProfessionalApplication = typeof professionalApplications.$inferSelect;
export type ApplicationVersion = typeof applicationVersions.$inferSelect;
export type ApplicationDocument = typeof applicationDocuments.$inferSelect;
export type ReviewDecision = typeof reviewDecisions.$inferSelect;
export type ProfessionalAccount = typeof professionalAccounts.$inferSelect;
export type PendingUpload = typeof pendingUploads.$inferSelect;
export type NotificationRecord = typeof notificationRecords.$inferSelect;
export type StorageDeletion = typeof storageDeletions.$inferSelect;

export type Profile = typeof profiles.$inferSelect;
export type NewProfile = typeof profiles.$inferInsert;
export type AccountToken = typeof accountTokens.$inferSelect;
export type AppSession = typeof appSessions.$inferSelect;
export type RateLimitRow = typeof rateLimits.$inferSelect;

// ---------------------------------------------------------------------------------------------------------------------
// Slice 004, professional availability. Follows specs/004-availability/data-model.md.
// The duration and weekday CHECKs, the no-overlap EXCLUDE constraint, the three indexes and row security (on, no
// policies) for all three tables are written by hand in drizzle/0009_availability_constraints_rls.sql.
// ---------------------------------------------------------------------------------------------------------------------

/** data-model.md, `availability_slots.state`. This slice writes `open` and `blocked`; the booking slice writes `held` and `confirmed` (FR-019). */
export const slotState = pgEnum("slot_state", ["open", "held", "confirmed", "blocked"]);

/** data-model.md, `availability_slots`: one bookable block of a professional's time. `starts_at` is a UTC instant (Constitution III). */
export const availabilitySlots = pgTable("availability_slots", {
  id: uuid("id").primaryKey().defaultRandom(),
  professionalId: uuid("professional_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  durationMinutes: smallint("duration_minutes").notNull(),
  state: slotState("state").notNull().default("open"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("availability_slots_id_professional_id_unique").on(table.id, table.professionalId)]);

/** data-model.md, `weekly_days_off`: one row per professional. 0 = Sunday to 6 = Saturday; the default is Friday and Saturday (FR-008). */
export const weeklyDaysOff = pgTable("weekly_days_off", {
  professionalId: uuid("professional_id")
    .primaryKey()
    .references(() => profiles.id, { onDelete: "cascade" }),
  weekdays: smallint("weekdays").array().notNull().default([5, 6]),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** data-model.md, `availability_closures`: a one-off day off or block. Hard-deleted when removed. `reason` is private to the owner (FR-016). */
export const availabilityClosures = pgTable("availability_closures", {
  id: uuid("id").primaryKey().defaultRandom(),
  professionalId: uuid("professional_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  /** The Africa/Cairo calendar date, "YYYY-MM-DD" (`CairoDay.key`). */
  cairoDate: date("cairo_date", { mode: "string" }).notNull(),
  wholeDay: boolean("whole_day").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  reason: text("reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------------------------------------------------------------------------------------------------------------------
// Slice 005, booking persistence. Hand-written trigger and the column-specific composite-FK action live in 0013 because
// Drizzle's PostgreSQL foreignKey builder cannot express `ON DELETE SET NULL (slot_id)`; the SQL migration is canonical.
// All booking and continuation tables use RLS with no policies, matching the server-only access model.
// ---------------------------------------------------------------------------------------------------------------------

export const bookingSessionType = pgEnum("booking_session_type", ["individual", "couple"]);
export const bookingStatus = pgEnum("booking_status", ["awaiting", "review", "confirmed", "rejected", "expired", "cancelled"]);
export const bookingNoticeClass = pgEnum("booking_notice_class", ["standard", "short_notice"]);

export const bookings = pgTable("bookings", {
  id: uuid("id").primaryKey().defaultRandom(),
  reference: text("reference").notNull().unique("bookings_reference_key"),
  slotId: uuid("slot_id"),
  professionalId: uuid("professional_id").notNull().references(() => profiles.id, { onDelete: "restrict" }),
  originalSlotId: uuid("original_slot_id").notNull(),
  clientAccountId: uuid("client_account_id").references(() => profiles.id, { onDelete: "restrict" }),
  clientName: text("client_name").notNull(),
  clientEmail: text("client_email").notNull(),
  clientMobile: text("client_mobile").notNull(),
  sessionType: bookingSessionType("session_type").notNull(),
  priceMinor: integer("price_minor").notNull(),
  policySnapshot: text("policy_snapshot").notNull(),
  policyLanguage: text("policy_language").notNull(),
  policyAcceptedAt: timestamp("policy_accepted_at", { withTimezone: true }).notNull(),
  mandatoryFloorSnapshot: text("mandatory_floor_snapshot").notNull(),
  termsRevision: integer("terms_revision").notNull(),
  dataConsentSnapshot: text("data_consent_snapshot").notNull(),
  dataConsentVersion: text("data_consent_version").notNull(),
  dataConsentLanguage: text("data_consent_language").notNull(),
  dataConsentAcceptedAt: timestamp("data_consent_accepted_at", { withTimezone: true }).notNull(),
  notes: text("notes"),
  status: bookingStatus("status").notNull(),
  noticeClass: bookingNoticeClass("notice_class").notNull(),
  holdHoursSnapshot: smallint("hold_hours_snapshot").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  configuredHoldExpiresAt: timestamp("configured_hold_expires_at", { withTimezone: true }).notNull(),
  uploadCutoffAt: timestamp("upload_cutoff_at", { withTimezone: true }).notNull(),
  standardReviewDeadlineAt: timestamp("standard_review_deadline_at", { withTimezone: true }),
  receiptUploadedAt: timestamp("receipt_uploaded_at", { withTimezone: true }),
  reviewDueAt: timestamp("review_due_at", { withTimezone: true }),
  escalateAt: timestamp("escalate_at", { withTimezone: true }),
  sessionStartsAtSnapshot: timestamp("session_starts_at_snapshot", { withTimezone: true }).notNull(),
  durationMinutesSnapshot: smallint("duration_minutes_snapshot").notNull(),
  sessionLink: text("session_link"),
  paymentInstructionsSnapshot: jsonb("payment_instructions_snapshot").$type<import("@/lib/validation/rules/booking-settings").PaymentInstructions>(),
  version: integer("version").notNull().default(1),
  attemptId: uuid("attempt_id").notNull().references(() => bookingAttempts.id, { onDelete: "restrict" }),
}, (table) => [
  check("bookings_active_slot_required_check", sql`${table.status} NOT IN ('awaiting', 'review', 'rejected', 'confirmed') OR ${table.slotId} IS NOT NULL`),
  check("bookings_reference_format_check", sql`${table.reference} ~ '^TH-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$'`),
  check("bookings_price_minor_check", sql`${table.priceMinor} BETWEEN 5000 AND 500000 AND ${table.priceMinor} % 100 = 0`),
  check("bookings_policy_evidence_check", sql`length(btrim(${table.policySnapshot})) > 0 AND ${table.policyLanguage} IN ('ar', 'en')`),
  check("bookings_floor_evidence_check", sql`length(btrim(${table.mandatoryFloorSnapshot})) > 0`),
  check("bookings_consent_evidence_check", sql`length(btrim(${table.dataConsentSnapshot})) > 0 AND length(btrim(${table.dataConsentVersion})) > 0 AND ${table.dataConsentLanguage} IN ('ar', 'en')`),
  check("bookings_notes_length_check", sql`${table.notes} IS NULL OR char_length(${table.notes}) <= 500`),
  check("bookings_terms_revision_check", sql`${table.termsRevision} > 0`),
  check("bookings_hold_hours_snapshot_check", sql`${table.holdHoursSnapshot} BETWEEN 1 AND 72`),
  check("bookings_duration_minutes_snapshot_check", sql`${table.durationMinutesSnapshot} BETWEEN 30 AND 120`),
  check("bookings_version_check", sql`${table.version} > 0`),
  check("bookings_upload_cutoff_check", sql`${table.uploadCutoffAt} > ${table.createdAt} AND ${table.uploadCutoffAt} < ${table.sessionStartsAtSnapshot}`),
  check("bookings_configured_hold_check", sql`${table.configuredHoldExpiresAt} > ${table.createdAt}`),
  check("bookings_confirmed_session_link_check", sql`${table.status} <> 'confirmed' OR (${table.sessionLink} IS NOT NULL AND ${table.sessionLink} ~* '^https://[^[:space:]]+$')`),
  uniqueIndex("bookings_one_active_per_slot").on(table.slotId).where(sql`${table.status} IN ('awaiting', 'review', 'rejected', 'confirmed')`),
  uniqueIndex("bookings_attempt_id_key").on(table.attemptId),
  index("bookings_professional_session_starts_idx").on(table.professionalId, table.sessionStartsAtSnapshot),
  index("bookings_client_created_idx").on(table.clientAccountId, table.createdAt),
  index("bookings_status_upload_cutoff_idx").on(table.status, table.uploadCutoffAt),
  foreignKey({ name: "bookings_slot_professional_fkey", columns: [table.slotId, table.professionalId], foreignColumns: [availabilitySlots.id, availabilitySlots.professionalId] }),
  uniqueIndex("bookings_id_attempt_id_unique").on(table.id, table.attemptId),
]);

export const bookingAttempts = pgTable("booking_attempts", {
  id: uuid("id").primaryKey(),
  capabilityHash: text("capability_hash").notNull().unique("booking_attempts_capability_hash_key"),
  professionalId: uuid("professional_id").notNull().references(() => profiles.id, { onDelete: "restrict" }),
  slotId: uuid("slot_id").references(() => availabilitySlots.id, { onDelete: "set null" }),
  originalSlotId: uuid("original_slot_id").notNull(),
  initiatingClientAccountId: uuid("initiating_client_account_id").references(() => profiles.id, { onDelete: "restrict" }),
  locale: text("locale").notNull(),
  offers: jsonb("offers").notNull(),
  currentOfferId: uuid("current_offer_id").notNull(),
  inputFingerprint: text("input_fingerprint"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
}, (table) => [
  check("booking_attempts_locale_check", sql`${table.locale} IN ('ar', 'en')`),
  check("booking_attempts_offers_object_check", sql`jsonb_typeof(${table.offers}) = 'object' AND ${table.offers} ? ${table.currentOfferId}::text`),
]);

export const bookingContinuations = pgTable("booking_continuations", {
  id: uuid("id").primaryKey(),
  secretHash: text("secret_hash").notNull().unique("booking_continuations_secret_hash_key"),
  attemptId: uuid("attempt_id").notNull().references(() => bookingAttempts.id, { onDelete: "restrict" }),
  bookingId: uuid("booking_id"),
  locale: text("locale").notNull(),
  signupAccountId: uuid("signup_account_id").references(() => profiles.id, { onDelete: "set null" }),
  confirmationTokenId: uuid("confirmation_token_id").unique("booking_continuations_confirmation_token_id_key"),
  state: text("state").notNull().default("pending"),
  confirmationConsumedAt: timestamp("confirmation_consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
}, (table) => [
  check("booking_continuations_locale_check", sql`${table.locale} IN ('ar', 'en')`),
  check("booking_continuations_state_check", sql`${table.state} IN ('pending', 'consumed')`),
  // The canonical composite token/account FK is installed in SQL with column-specific SET NULL on token_id.
  foreignKey({ name: "booking_continuations_exact_token_account_fkey", columns: [table.confirmationTokenId, table.signupAccountId], foreignColumns: [accountTokens.id, accountTokens.accountId] }),
  foreignKey({ name: "booking_continuations_exact_booking_attempt_fkey", columns: [table.bookingId, table.attemptId], foreignColumns: [bookings.id, bookings.attemptId] }).onDelete("restrict"),
]);

// Slice 006: independent public editor values and permanently owned canonical aliases.
export const professionalSpecialties = pgTable("professional_specialties", {
  id: uuid("id").primaryKey().defaultRandom(),
  professionalId: uuid("professional_id").notNull().references(() => professionalAccounts.accountId, { onDelete: "cascade" }),
  kind: text("kind").notNull(), listedCode: text("listed_code"), customLabel: text("custom_label"), position: integer("position").notNull(),
});
export const professionalCareerEntries = pgTable("professional_career_entries", {
  id: uuid("id").primaryKey().defaultRandom(),
  professionalId: uuid("professional_id").notNull().references(() => professionalAccounts.accountId, { onDelete: "cascade" }),
  kind: text("kind").notNull(), title: text("title").notNull(), institution: text("institution").notNull(), description: text("description"),
  startYear: smallint("start_year"), endYear: smallint("end_year"), position: integer("position").notNull(),
});
export const professionalHandles = pgTable("professional_handles", {
  canonicalHandle: text("canonical_handle").primaryKey(),
  professionalId: uuid("professional_id").notNull().references(() => professionalAccounts.accountId, { onDelete: "cascade" }),
  firstReservedAt: timestamp("first_reserved_at", { withTimezone: true }).notNull().defaultNow(),
});
