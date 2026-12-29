-- Slice 005 T012: canonical booking snapshots and lifecycle columns. Constraints/indexes are
-- deliberately added in 0013 so the final attempt FK and composite slot FK are installed together.
CREATE TYPE "public"."booking_session_type" AS ENUM('individual', 'couple');--> statement-breakpoint
CREATE TYPE "public"."booking_status" AS ENUM('awaiting', 'review', 'confirmed', 'rejected', 'expired', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."booking_notice_class" AS ENUM('standard', 'short_notice');--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"slot_id" uuid,
	"professional_id" uuid NOT NULL,
	"original_slot_id" uuid NOT NULL,
	"client_account_id" uuid,
	"client_name" text NOT NULL,
	"client_email" text NOT NULL,
	"client_mobile" text NOT NULL,
	"session_type" "booking_session_type" NOT NULL,
	"price_minor" integer NOT NULL,
	"policy_snapshot" text NOT NULL,
	"policy_language" text NOT NULL,
	"policy_accepted_at" timestamp with time zone NOT NULL,
	"mandatory_floor_snapshot" text NOT NULL,
	"terms_revision" integer NOT NULL,
	"data_consent_snapshot" text NOT NULL,
	"data_consent_version" text NOT NULL,
	"data_consent_language" text NOT NULL,
	"data_consent_accepted_at" timestamp with time zone NOT NULL,
	"notes" text,
	"status" "booking_status" NOT NULL,
	"notice_class" "booking_notice_class" NOT NULL,
	"hold_hours_snapshot" smallint NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"configured_hold_expires_at" timestamp with time zone NOT NULL,
	"upload_cutoff_at" timestamp with time zone NOT NULL,
	"standard_review_deadline_at" timestamp with time zone,
	"receipt_uploaded_at" timestamp with time zone,
	"review_due_at" timestamp with time zone,
	"escalate_at" timestamp with time zone,
	"session_starts_at_snapshot" timestamp with time zone NOT NULL,
	"duration_minutes_snapshot" smallint NOT NULL,
	"session_link" text,
	"version" integer DEFAULT 1 NOT NULL,
	"attempt_id" uuid NOT NULL
);--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_professional_id_profiles_id_fk" FOREIGN KEY ("professional_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_client_account_id_profiles_id_fk" FOREIGN KEY ("client_account_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ENABLE ROW LEVEL SECURITY;
