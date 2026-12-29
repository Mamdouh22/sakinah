-- Slice 005 T014: authoritative checks and indexes. No time-dependent index predicate.
ALTER TABLE "professional_accounts" ADD CONSTRAINT "professional_accounts_handle_check" CHECK ("handle" IS NULL OR "handle" ~ '^[a-z0-9._-]{3,30}$');--> statement-breakpoint
CREATE UNIQUE INDEX "professional_accounts_handle_unique" ON "professional_accounts" ("handle") WHERE "handle" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "professional_accounts" ADD CONSTRAINT "professional_accounts_gender_check" CHECK ("gender" IS NULL OR "gender" IN ('male', 'female'));--> statement-breakpoint
ALTER TABLE "professional_accounts" ADD CONSTRAINT "professional_accounts_price_individual_minor_check" CHECK ("price_individual_minor" IS NULL OR ("price_individual_minor" BETWEEN 5000 AND 500000 AND "price_individual_minor" % 100 = 0));--> statement-breakpoint
ALTER TABLE "professional_accounts" ADD CONSTRAINT "professional_accounts_price_couple_minor_check" CHECK ("price_couple_minor" IS NULL OR ("price_couple_minor" BETWEEN 5000 AND 500000 AND "price_couple_minor" % 100 = 0));--> statement-breakpoint
ALTER TABLE "professional_accounts" ADD CONSTRAINT "professional_accounts_hold_hours_check" CHECK ("hold_hours" BETWEEN 1 AND 72);--> statement-breakpoint
ALTER TABLE "professional_accounts" ADD CONSTRAINT "professional_accounts_booking_terms_revision_check" CHECK ("booking_terms_revision" > 0);--> statement-breakpoint
CREATE FUNCTION "professional_booking_terms_revision_guard"() RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
  IF NEW."booking_terms_revision" < OLD."booking_terms_revision" THEN
    RAISE EXCEPTION 'booking terms revision cannot decrease' USING ERRCODE = '23514';
  END IF;
  IF (NEW."price_individual_minor", NEW."price_couple_minor", NEW."policy_ar", NEW."policy_en", NEW."hold_hours", NEW."accepts_short_notice")
     IS DISTINCT FROM
     (OLD."price_individual_minor", OLD."price_couple_minor", OLD."policy_ar", OLD."policy_en", OLD."hold_hours", OLD."accepts_short_notice")
     AND NEW."booking_terms_revision" <= OLD."booking_terms_revision" THEN
    RAISE EXCEPTION 'booking terms revision must increase when settings change' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$fn$;--> statement-breakpoint
CREATE TRIGGER "professional_booking_terms_revision_guard" BEFORE UPDATE ON "professional_accounts" FOR EACH ROW EXECUTE FUNCTION "professional_booking_terms_revision_guard"();--> statement-breakpoint
ALTER TABLE "account_tokens" ADD CONSTRAINT "account_tokens_id_account_id_unique" UNIQUE ("id", "account_id");--> statement-breakpoint
ALTER TABLE "booking_continuations" DROP CONSTRAINT "booking_continuations_confirmation_token_id_account_tokens_id_fk";--> statement-breakpoint
ALTER TABLE "booking_continuations" DROP CONSTRAINT "booking_continuations_booking_id_bookings_id_fk";--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_id_attempt_id_unique" UNIQUE ("id", "attempt_id");--> statement-breakpoint
ALTER TABLE "booking_continuations" ADD CONSTRAINT "booking_continuations_exact_booking_attempt_fkey" FOREIGN KEY ("booking_id", "attempt_id") REFERENCES "public"."bookings"("id", "attempt_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_continuations" ADD CONSTRAINT "booking_continuations_exact_token_account_fkey" FOREIGN KEY ("confirmation_token_id", "signup_account_id") REFERENCES "public"."account_tokens"("id", "account_id") ON DELETE SET NULL ("confirmation_token_id") ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_attempts" ADD CONSTRAINT "booking_attempts_offers_object_check" CHECK (jsonb_typeof("offers") = 'object' AND "offers" ? "current_offer_id"::text);--> statement-breakpoint
CREATE FUNCTION "booking_attempt_immutable_offer_guard"() RETURNS trigger LANGUAGE plpgsql AS $fn$
DECLARE old_offer_key text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    FOR old_offer_key IN SELECT jsonb_object_keys(OLD."offers") LOOP
      IF NOT (NEW."offers" ? old_offer_key) OR NEW."offers" -> old_offer_key IS DISTINCT FROM OLD."offers" -> old_offer_key THEN
        RAISE EXCEPTION 'booking offer versions are immutable' USING ERRCODE = '23514';
      END IF;
    END LOOP;
    IF OLD."input_fingerprint" IS NOT NULL AND NEW."input_fingerprint" IS DISTINCT FROM OLD."input_fingerprint" THEN
      RAISE EXCEPTION 'successful booking attempt fingerprint is immutable' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF jsonb_typeof(NEW."offers") <> 'object' OR NOT (NEW."offers" ? NEW."current_offer_id"::text) THEN
    RAISE EXCEPTION 'current offer must be present in offer versions' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$fn$;--> statement-breakpoint
CREATE TRIGGER "booking_attempt_immutable_offer_guard" BEFORE INSERT OR UPDATE ON "booking_attempts" FOR EACH ROW EXECUTE FUNCTION "booking_attempt_immutable_offer_guard"();--> statement-breakpoint
ALTER TABLE "availability_slots" ADD CONSTRAINT "availability_slots_id_professional_id_unique" UNIQUE ("id", "professional_id");--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_slot_professional_fkey" FOREIGN KEY ("slot_id", "professional_id") REFERENCES "public"."availability_slots"("id", "professional_id") ON DELETE SET NULL ("slot_id") ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_active_slot_required_check" CHECK ("status" NOT IN ('awaiting', 'review', 'rejected', 'confirmed') OR "slot_id" IS NOT NULL);--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_reference_format_check" CHECK ("reference" ~ '^TH-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$');--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_price_minor_check" CHECK ("price_minor" BETWEEN 5000 AND 500000 AND "price_minor" % 100 = 0);--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_policy_evidence_check" CHECK (length(btrim("policy_snapshot")) > 0 AND "policy_language" IN ('ar', 'en') AND "policy_accepted_at" IS NOT NULL);--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_floor_evidence_check" CHECK (length(btrim("mandatory_floor_snapshot")) > 0);--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_consent_evidence_check" CHECK (length(btrim("data_consent_snapshot")) > 0 AND length(btrim("data_consent_version")) > 0 AND "data_consent_language" IN ('ar', 'en') AND "data_consent_accepted_at" IS NOT NULL);--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_notes_length_check" CHECK ("notes" IS NULL OR char_length("notes") <= 500);--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_terms_revision_check" CHECK ("terms_revision" > 0);--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_hold_hours_snapshot_check" CHECK ("hold_hours_snapshot" BETWEEN 1 AND 72);--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_duration_minutes_snapshot_check" CHECK ("duration_minutes_snapshot" BETWEEN 30 AND 120);--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_version_check" CHECK ("version" > 0);--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_upload_cutoff_check" CHECK ("upload_cutoff_at" > "created_at" AND "upload_cutoff_at" < "session_starts_at_snapshot");--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_configured_hold_check" CHECK ("configured_hold_expires_at" > "created_at");--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_confirmed_session_link_check" CHECK ("status" <> 'confirmed' OR ("session_link" IS NOT NULL AND "session_link" ~* '^https://[^[:space:]]+$'));--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_attempt_id_key" UNIQUE ("attempt_id");--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_reference_key" UNIQUE ("reference");--> statement-breakpoint
CREATE UNIQUE INDEX "bookings_one_active_per_slot" ON "bookings" ("slot_id") WHERE "status" IN ('awaiting', 'review', 'rejected', 'confirmed');--> statement-breakpoint
CREATE INDEX "bookings_professional_session_starts_idx" ON "bookings" ("professional_id", "session_starts_at_snapshot");--> statement-breakpoint
CREATE INDEX "bookings_client_created_idx" ON "bookings" ("client_account_id", "created_at");--> statement-breakpoint
CREATE INDEX "bookings_status_upload_cutoff_idx" ON "bookings" ("status", "upload_cutoff_at");--> statement-breakpoint
ALTER TABLE "bookings" ENABLE ROW LEVEL SECURITY;
