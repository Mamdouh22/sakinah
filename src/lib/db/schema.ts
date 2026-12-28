import { boolean, date, foreignKey, index, integer, pgEnum, pgTable, primaryKey, smallint, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { pgSchema } from "drizzle-orm/pg-core";

const testAuthSchema = process.env.SAKINAH_TEST_MODE === "1" ? process.env.SAKINAH_TEST_AUTH_SCHEMA ?? "" : "auth";
if (process.env.SAKINAH_TEST_MODE === "1" && !/^sakinah_auth_[a-f0-9]{16}$/.test(testAuthSchema)) throw new Error("Test schema mapping rejected: auth schema is not run-owned.");
const authUsers = pgSchema(testAuthSchema).table("users", { id: uuid("id").primaryKey() });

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
});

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
});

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
});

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
