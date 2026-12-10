-- Hand-written rules for the accounts tables (specs/002-accounts-sign-in/data-model.md).
-- Kept apart from the generated file. This file also runs in the in-process test database (tests/unit/db/harness.ts).

-- Row security ON for all four tables, with NO policies. This is deny-all for the Supabase public interface,
-- a second lock behind switching the Data API off (research R-02). The app connects with its own server
-- connection, which is not subject to these rules, so authorisation stays in server code.
ALTER TABLE "profiles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "account_tokens" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "app_sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "rate_limits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

-- profiles.mobile: normalised Egyptian mobile only, +201 then 0, 1, 2 or 5, then eight digits.
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_mobile_pattern_check" CHECK ("mobile" ~ '^\+201[0125][0-9]{8}$');--> statement-breakpoint

-- profiles.preferred_language: Arabic or English only.
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_preferred_language_check" CHECK ("preferred_language" IN ('ar', 'en'));--> statement-breakpoint

-- profiles.email: unique ignoring letter case (FR-005).
CREATE UNIQUE INDEX "profiles_email_lower_key" ON "profiles" (lower("email"));--> statement-breakpoint

-- app_sessions: a password reset revokes every session of one account, so look them up by account.
CREATE INDEX "app_sessions_account_id_idx" ON "app_sessions" ("account_id");
