-- Hand-written rules for the onboarding tables (specs/003-professional-onboarding/data-model.md).
-- Kept apart from the generated file 0005. This file also runs in the in-process test database (tests/unit/db/harness.ts).
-- It never uses the account_role values 'applicant' or 'rejected' (research R-01): those were added in 0004 and must not
-- be used in the transaction that adds them.

-- Row security ON for all eight new tables, with NO policies: deny-all for the Supabase public interface, a second lock
-- behind switching the Data API off. The app's own server connection is not subject to it (same as slice 002, 0001).
ALTER TABLE "professional_applications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "application_versions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "application_documents" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "review_decisions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "professional_accounts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pending_uploads" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "notification_records" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "storage_deletions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

-- professional_applications.account_id: at most one open application per account (FR-008).
CREATE UNIQUE INDEX "professional_applications_one_open_key" ON "professional_applications" ("account_id") WHERE "status" IN ('awaiting_email', 'under_review', 'needs_info');--> statement-breakpoint

-- application_versions: name at most 100 characters; years 0 to 60; 1 to 5 specialties; licence number pattern when present.
ALTER TABLE "application_versions" ADD CONSTRAINT "application_versions_full_name_check" CHECK (char_length("full_name") <= 100);--> statement-breakpoint
ALTER TABLE "application_versions" ADD CONSTRAINT "application_versions_years_check" CHECK ("years_of_experience" BETWEEN 0 AND 60);--> statement-breakpoint
ALTER TABLE "application_versions" ADD CONSTRAINT "application_versions_specialties_check" CHECK (cardinality("specialty_codes") BETWEEN 1 AND 5);--> statement-breakpoint
ALTER TABLE "application_versions" ADD CONSTRAINT "application_versions_licence_check" CHECK ("licence_number" IS NULL OR "licence_number" ~ '^[A-Z]{2,5}-?[0-9]{3,8}$');--> statement-breakpoint

-- application_documents: real type and size (4 MB = 4 194 304 bytes); one path per file; one current identity document.
ALTER TABLE "application_documents" ADD CONSTRAINT "application_documents_content_type_check" CHECK ("content_type" IN ('image/jpeg', 'image/png', 'application/pdf'));--> statement-breakpoint
ALTER TABLE "application_documents" ADD CONSTRAINT "application_documents_size_check" CHECK ("size_bytes" BETWEEN 1 AND 4194304);--> statement-breakpoint
CREATE UNIQUE INDEX "application_documents_storage_path_key" ON "application_documents" ("storage_path");--> statement-breakpoint
CREATE UNIQUE INDEX "application_documents_one_current_identity_key" ON "application_documents" ("application_id") WHERE "kind" = 'identity' AND "removed_in_version" IS NULL;--> statement-breakpoint

-- review_decisions: a version is decided once (FR-017); reason 10 to 500 characters on needs_info and reject, none on approve;
-- approval needs the identity check. The licence check is never required (FR-015).
CREATE UNIQUE INDEX "review_decisions_version_key" ON "review_decisions" ("application_id", "version_no");--> statement-breakpoint
ALTER TABLE "review_decisions" ADD CONSTRAINT "review_decisions_reason_check" CHECK (
  ("decision" = 'approve' AND "reason" IS NULL)
  OR ("decision" <> 'approve' AND "reason" IS NOT NULL AND char_length("reason") BETWEEN 10 AND 500)
);--> statement-breakpoint
ALTER TABLE "review_decisions" ADD CONSTRAINT "review_decisions_identity_check" CHECK ("decision" <> 'approve' OR "identity_check" = true);--> statement-breakpoint

-- review_decisions is append-only: a decision is never edited (research R-07).
CREATE FUNCTION "review_decisions_refuse_update"() RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
  RAISE EXCEPTION 'review_decisions rows are never edited' USING ERRCODE = 'restrict_violation';
END;
$fn$;--> statement-breakpoint
CREATE TRIGGER "review_decisions_no_update" BEFORE UPDATE ON "review_decisions" FOR EACH ROW EXECUTE FUNCTION "review_decisions_refuse_update"();--> statement-breakpoint

-- notification_records: one email per event, application and version (FR-030, research R-07).
CREATE UNIQUE INDEX "notification_records_event_key" ON "notification_records" ("event", "application_id", "version_no");--> statement-breakpoint
ALTER TABLE "notification_records" ADD CONSTRAINT "notification_records_language_check" CHECK ("language" IN ('ar', 'en'));--> statement-breakpoint

-- pending_uploads: same type and size rules as the document it becomes.
ALTER TABLE "pending_uploads" ADD CONSTRAINT "pending_uploads_content_type_check" CHECK ("content_type" IN ('image/jpeg', 'image/png', 'application/pdf'));--> statement-breakpoint
ALTER TABLE "pending_uploads" ADD CONSTRAINT "pending_uploads_size_check" CHECK ("size_bytes" BETWEEN 1 AND 4194304);--> statement-breakpoint

-- Every deleted document row, including one removed by a cascade (the 7-day purge), queues its stored file for removal
-- (research R-06). Files are removed through the Storage API by the hourly job, never by SQL.
CREATE FUNCTION "application_documents_queue_file_removal"() RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
  INSERT INTO "storage_deletions" ("storage_path") VALUES (OLD."storage_path");
  RETURN OLD;
END;
$fn$;--> statement-breakpoint
CREATE TRIGGER "application_documents_after_delete" AFTER DELETE ON "application_documents" FOR EACH ROW EXECUTE FUNCTION "application_documents_queue_file_removal"();
