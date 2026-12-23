-- Hand-written rules for the availability tables (specs/004-availability/data-model.md).
-- Kept apart from the generated file 0008. This file also runs in the in-process test database (tests/unit/db/harness.ts).
-- Additive only (research R-06): it creates no pg_cron job and reads or writes no Vault secret.

-- btree_gist lets one EXCLUDE constraint compare a uuid with "=" and a time range with "&&" (research R-01).
CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint

-- availability_slots: length 30 to 120 minutes (FR-002). Also checked in TypeScript, src/lib/validation/rules/slot-duration.ts.
ALTER TABLE "availability_slots" ADD CONSTRAINT "availability_slots_duration_check" CHECK ("duration_minutes" BETWEEN 30 AND 120);--> statement-breakpoint

-- availability_slots: one professional's slots never overlap, in every state including blocked (FR-004, research R-01).
-- The range is half-open, so two slots that exactly abut do not overlap (FR-017: no minimum gap).
-- The range is built on the UTC wall-clock value ("AT TIME ZONE 'UTC'") and make_interval, not on the timestamptz column
-- directly: timestamptz arithmetic depends on the session time zone, so Postgres refuses it in an index expression.
ALTER TABLE "availability_slots" ADD CONSTRAINT "availability_slots_no_overlap" EXCLUDE USING gist (
  "professional_id" WITH =,
  tsrange(("starts_at" AT TIME ZONE 'UTC'), ("starts_at" AT TIME ZONE 'UTC') + make_interval(mins => "duration_minutes"::int), '[)') WITH &&
);--> statement-breakpoint

-- weekly_days_off.weekdays: every value 0 to 6, no duplicate, stored in order. A subquery is not allowed inside a CHECK,
-- so the order and duplicate test lives in a small function, as the review_decisions triggers do in 0006.
CREATE FUNCTION "weekdays_are_sorted_distinct"(days smallint[]) RETURNS boolean LANGUAGE sql IMMUTABLE AS $fn$
  SELECT days = ARRAY(SELECT DISTINCT d FROM unnest(days) AS d ORDER BY d);
$fn$;--> statement-breakpoint
ALTER TABLE "weekly_days_off" ADD CONSTRAINT "weekly_days_off_weekdays_range_check" CHECK ("weekdays" <@ ARRAY[0,1,2,3,4,5,6]::smallint[]);--> statement-breakpoint
ALTER TABLE "weekly_days_off" ADD CONSTRAINT "weekly_days_off_weekdays_sorted_check" CHECK ("weekdays_are_sorted_distinct"("weekdays"));--> statement-breakpoint

-- availability_closures: a whole-day closure has no times; a part-day closure has both, the end after the start.
-- "Same Cairo date" needs the zone database, so it is checked in TypeScript only (src/lib/validation/rules/closure-range.ts).
ALTER TABLE "availability_closures" ADD CONSTRAINT "availability_closures_shape_check" CHECK (
  ("whole_day" AND "starts_at" IS NULL AND "ends_at" IS NULL)
  OR (NOT "whole_day" AND "starts_at" IS NOT NULL AND "ends_at" IS NOT NULL AND "ends_at" > "starts_at")
);--> statement-breakpoint

-- Indexes: week view and overlap lookups, held/confirmed lookups, upcoming closures.
CREATE INDEX "availability_slots_professional_starts_at_idx" ON "availability_slots" ("professional_id", "starts_at");--> statement-breakpoint
CREATE INDEX "availability_slots_professional_state_idx" ON "availability_slots" ("professional_id", "state");--> statement-breakpoint
CREATE INDEX "availability_closures_professional_date_idx" ON "availability_closures" ("professional_id", "cairo_date");--> statement-breakpoint

-- Row security ON for all three new tables, with NO policies: deny-all for the Supabase public interface, a second lock
-- behind switching the Data API off. The app's own server connection is not subject to it (same as 0001 and 0006).
ALTER TABLE "availability_slots" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "weekly_days_off" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "availability_closures" ENABLE ROW LEVEL SECURITY;
