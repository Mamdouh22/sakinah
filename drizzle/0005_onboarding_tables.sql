CREATE TYPE "public"."application_status" AS ENUM('awaiting_email', 'under_review', 'needs_info', 'rejected', 'approved');--> statement-breakpoint
CREATE TYPE "public"."document_kind" AS ENUM('identity', 'certificate');--> statement-breakpoint
CREATE TYPE "public"."notification_event" AS ENUM('application_ready', 'application_approved', 'application_needs_info', 'application_rejected');--> statement-breakpoint
CREATE TYPE "public"."notification_status" AS ENUM('queued', 'sent', 'failed');--> statement-breakpoint
CREATE TYPE "public"."professional_type" AS ENUM('therapist', 'psychiatrist');--> statement-breakpoint
CREATE TYPE "public"."review_decision" AS ENUM('approve', 'needs_info', 'reject');--> statement-breakpoint
CREATE TABLE "application_documents" (
	"id" uuid PRIMARY KEY NOT NULL,
	"application_id" uuid NOT NULL,
	"kind" "document_kind" NOT NULL,
	"storage_path" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"added_in_version" integer NOT NULL,
	"removed_in_version" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "application_versions" (
	"application_id" uuid NOT NULL,
	"version_no" integer NOT NULL,
	"full_name" text NOT NULL,
	"years_of_experience" smallint NOT NULL,
	"specialty_codes" text[] NOT NULL,
	"licence_number" text,
	"terms_accepted_at" timestamp with time zone NOT NULL,
	"submitted_at" timestamp with time zone NOT NULL,
	CONSTRAINT "application_versions_pkey" PRIMARY KEY("application_id","version_no")
);
--> statement-breakpoint
CREATE TABLE "notification_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event" "notification_event" NOT NULL,
	"application_id" uuid NOT NULL,
	"version_no" integer NOT NULL,
	"status" "notification_status" DEFAULT 'queued' NOT NULL,
	"failure_code" text,
	"language" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "pending_uploads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"account_id" uuid,
	"kind" "document_kind" NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"claimed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "professional_accounts" (
	"account_id" uuid PRIMARY KEY NOT NULL,
	"approval_decision_id" uuid NOT NULL,
	"approved_at" timestamp with time zone NOT NULL,
	"suspended_at" timestamp with time zone,
	"licence_revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "professional_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"professional_type" "professional_type" NOT NULL,
	"status" "application_status" NOT NULL,
	"current_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewable_at" timestamp with time zone,
	"decided_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "review_decisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"version_no" integer NOT NULL,
	"decision" "review_decision" NOT NULL,
	"reason" text,
	"identity_check" boolean NOT NULL,
	"licence_check" boolean,
	"decided_by" uuid NOT NULL,
	"decided_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "storage_deletions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"storage_path" text NOT NULL,
	"queued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "application_documents" ADD CONSTRAINT "application_documents_application_id_professional_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."professional_applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_versions" ADD CONSTRAINT "application_versions_application_id_professional_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."professional_applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_records" ADD CONSTRAINT "notification_records_application_id_professional_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."professional_applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "professional_accounts" ADD CONSTRAINT "professional_accounts_account_id_profiles_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "professional_accounts" ADD CONSTRAINT "professional_accounts_approval_decision_id_review_decisions_id_fk" FOREIGN KEY ("approval_decision_id") REFERENCES "public"."review_decisions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "professional_applications" ADD CONSTRAINT "professional_applications_account_id_profiles_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_decisions" ADD CONSTRAINT "review_decisions_decided_by_profiles_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_decisions" ADD CONSTRAINT "review_decisions_version_fkey" FOREIGN KEY ("application_id","version_no") REFERENCES "public"."application_versions"("application_id","version_no") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "application_documents_application_id_idx" ON "application_documents" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "pending_uploads_expires_at_idx" ON "pending_uploads" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "professional_applications_account_id_idx" ON "professional_applications" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "professional_applications_status_reviewable_at_idx" ON "professional_applications" USING btree ("status","reviewable_at");