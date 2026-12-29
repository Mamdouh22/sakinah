-- Slice 005 T013: private selection/offer and exact auth-return contexts.
CREATE TABLE "booking_attempts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"capability_hash" text NOT NULL,
	"professional_id" uuid NOT NULL,
	"slot_id" uuid,
	"original_slot_id" uuid NOT NULL,
	"initiating_client_account_id" uuid,
	"locale" text NOT NULL,
	"offers" jsonb NOT NULL,
	"current_offer_id" uuid NOT NULL,
	"input_fingerprint" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);--> statement-breakpoint
ALTER TABLE "booking_attempts" ADD CONSTRAINT "booking_attempts_capability_hash_key" UNIQUE ("capability_hash");--> statement-breakpoint
ALTER TABLE "booking_attempts" ADD CONSTRAINT "booking_attempts_professional_id_profiles_id_fk" FOREIGN KEY ("professional_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_attempts" ADD CONSTRAINT "booking_attempts_slot_id_availability_slots_id_fk" FOREIGN KEY ("slot_id") REFERENCES "public"."availability_slots"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_attempts" ADD CONSTRAINT "booking_attempts_initiating_client_account_id_profiles_id_fk" FOREIGN KEY ("initiating_client_account_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_attempts" ADD CONSTRAINT "booking_attempts_locale_check" CHECK ("locale" IN ('ar', 'en'));--> statement-breakpoint
ALTER TABLE "booking_attempts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "booking_continuations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"secret_hash" text NOT NULL,
	"attempt_id" uuid NOT NULL,
	"booking_id" uuid,
	"locale" text NOT NULL,
	"signup_account_id" uuid,
	"confirmation_token_id" uuid,
	"state" text DEFAULT 'pending' NOT NULL,
	"confirmation_consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "booking_continuations" ADD CONSTRAINT "booking_continuations_secret_hash_key" UNIQUE ("secret_hash");--> statement-breakpoint
ALTER TABLE "booking_continuations" ADD CONSTRAINT "booking_continuations_confirmation_token_id_key" UNIQUE ("confirmation_token_id");--> statement-breakpoint
ALTER TABLE "booking_continuations" ADD CONSTRAINT "booking_continuations_attempt_id_booking_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."booking_attempts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_continuations" ADD CONSTRAINT "booking_continuations_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_continuations" ADD CONSTRAINT "booking_continuations_signup_account_id_profiles_id_fk" FOREIGN KEY ("signup_account_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_continuations" ADD CONSTRAINT "booking_continuations_confirmation_token_id_account_tokens_id_fk" FOREIGN KEY ("confirmation_token_id") REFERENCES "public"."account_tokens"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_continuations" ADD CONSTRAINT "booking_continuations_locale_check" CHECK ("locale" IN ('ar', 'en'));--> statement-breakpoint
ALTER TABLE "booking_continuations" ADD CONSTRAINT "booking_continuations_state_check" CHECK ("state" IN ('pending', 'consumed'));--> statement-breakpoint
ALTER TABLE "booking_continuations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_attempt_id_booking_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."booking_attempts"("id") ON DELETE restrict ON UPDATE no action;
