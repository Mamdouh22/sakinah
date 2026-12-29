-- Slice 005 T011: additive booking settings only. Existing professionals remain unset;
-- no synthetic prices, policies, or handles are backfilled here.
ALTER TABLE "professional_accounts" ADD COLUMN "handle" text;--> statement-breakpoint
ALTER TABLE "professional_accounts" ADD COLUMN "bio" text;--> statement-breakpoint
ALTER TABLE "professional_accounts" ADD COLUMN "gender" text;--> statement-breakpoint
ALTER TABLE "professional_accounts" ADD COLUMN "price_individual_minor" integer;--> statement-breakpoint
ALTER TABLE "professional_accounts" ADD COLUMN "price_couple_minor" integer;--> statement-breakpoint
ALTER TABLE "professional_accounts" ADD COLUMN "hold_hours" smallint DEFAULT 24 NOT NULL;--> statement-breakpoint
ALTER TABLE "professional_accounts" ADD COLUMN "accepts_short_notice" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "professional_accounts" ADD COLUMN "policy_ar" text;--> statement-breakpoint
ALTER TABLE "professional_accounts" ADD COLUMN "policy_en" text;--> statement-breakpoint
ALTER TABLE "professional_accounts" ADD COLUMN "booking_terms_revision" integer DEFAULT 1 NOT NULL;
