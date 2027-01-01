-- Slice 006 Stage 1C. Nullable legacy instructions remain explicitly unknown.
ALTER TABLE "professional_accounts" ADD COLUMN "instapay_address" text;--> statement-breakpoint
ALTER TABLE "professional_accounts" ADD COLUMN "vodafone_cash_number" text;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "payment_instructions_snapshot" jsonb;--> statement-breakpoint
-- Accepted evidence is immutable; receipt/review/status/version fields remain lifecycle state.
CREATE FUNCTION "booking_accepted_evidence_guard"() RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
  IF (NEW."id", NEW."reference", NEW."professional_id", NEW."original_slot_id", NEW."attempt_id",
      NEW."client_name", NEW."client_email", NEW."client_mobile", NEW."notes",
      NEW."session_type", NEW."price_minor", NEW."policy_snapshot", NEW."policy_language", NEW."policy_accepted_at",
      NEW."mandatory_floor_snapshot", NEW."terms_revision", NEW."data_consent_snapshot", NEW."data_consent_version",
      NEW."data_consent_language", NEW."data_consent_accepted_at", NEW."notice_class", NEW."hold_hours_snapshot",
      NEW."created_at", NEW."configured_hold_expires_at", NEW."upload_cutoff_at", NEW."standard_review_deadline_at",
      NEW."session_starts_at_snapshot", NEW."duration_minutes_snapshot", NEW."payment_instructions_snapshot")
    IS DISTINCT FROM
     (OLD."id", OLD."reference", OLD."professional_id", OLD."original_slot_id", OLD."attempt_id",
      OLD."client_name", OLD."client_email", OLD."client_mobile", OLD."notes",
      OLD."session_type", OLD."price_minor", OLD."policy_snapshot", OLD."policy_language", OLD."policy_accepted_at",
      OLD."mandatory_floor_snapshot", OLD."terms_revision", OLD."data_consent_snapshot", OLD."data_consent_version",
      OLD."data_consent_language", OLD."data_consent_accepted_at", OLD."notice_class", OLD."hold_hours_snapshot",
      OLD."created_at", OLD."configured_hold_expires_at", OLD."upload_cutoff_at", OLD."standard_review_deadline_at",
      OLD."session_starts_at_snapshot", OLD."duration_minutes_snapshot", OLD."payment_instructions_snapshot") THEN
    RAISE EXCEPTION 'accepted booking evidence is immutable' USING ERRCODE = '23514';
  END IF;
  -- A guest may attach once; retries for that account preserve ownership.
  IF OLD."client_account_id" IS NOT NULL AND NEW."client_account_id" IS DISTINCT FROM OLD."client_account_id" THEN
    RAISE EXCEPTION 'booking client attachment is immutable' USING ERRCODE = '23514';
  END IF;
  -- Keep the existing active-slot constraint authoritative for SET NULL refusal.
  -- Terminal deletion through the column-specific FK remains allowed.
  IF NEW."slot_id" IS DISTINCT FROM OLD."slot_id" AND NEW."slot_id" IS NOT NULL THEN
    RAISE EXCEPTION 'booking slot identity is immutable' USING ERRCODE = '23514';
  END IF;
  IF OLD."status" = 'confirmed' AND NEW."session_link" IS DISTINCT FROM OLD."session_link" THEN
    RAISE EXCEPTION 'confirmed joining evidence is immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$fn$;--> statement-breakpoint
CREATE TRIGGER "booking_accepted_evidence_guard" BEFORE UPDATE ON "bookings" FOR EACH ROW EXECUTE FUNCTION "booking_accepted_evidence_guard"();
