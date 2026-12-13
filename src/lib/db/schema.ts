import { boolean, integer, pgEnum, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { authUsers } from "drizzle-orm/supabase";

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

export type Profile = typeof profiles.$inferSelect;
export type NewProfile = typeof profiles.$inferInsert;
export type AccountToken = typeof accountTokens.$inferSelect;
export type AppSession = typeof appSessions.$inferSelect;
export type RateLimitRow = typeof rateLimits.$inferSelect;
