-- Slice 006 Stage 1B. Additive editor data; approved evidence and booking records are untouched.
ALTER TABLE "professional_accounts" ADD COLUMN public_display_name text, ADD COLUMN years_of_experience smallint CHECK (years_of_experience BETWEEN 0 AND 60), ADD COLUMN editor_version integer NOT NULL DEFAULT 0 CHECK (editor_version >= 0);
--> statement-breakpoint
CREATE TABLE "professional_specialties" (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), professional_id uuid NOT NULL REFERENCES "professional_accounts"(account_id) ON DELETE CASCADE, kind text NOT NULL CHECK (kind IN ('listed','custom')), listed_code text CHECK (listed_code IN ('individual_therapy','couples_therapy','family_therapy','child_adolescent_therapy','addiction_treatment','trauma_ptsd','anxiety_depression','career_life_coaching')), custom_label text, position integer NOT NULL CHECK (position >= 0), UNIQUE (professional_id,position), CHECK ((kind='listed' AND listed_code IS NOT NULL AND custom_label IS NULL) OR (kind='custom' AND listed_code IS NULL AND custom_label IS NOT NULL AND length(trim(custom_label)) BETWEEN 1 AND 100)));
--> statement-breakpoint
CREATE TABLE "professional_career_entries" (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), professional_id uuid NOT NULL REFERENCES "professional_accounts"(account_id) ON DELETE CASCADE, kind text NOT NULL CHECK (kind IN ('education','work')), title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 150), institution text NOT NULL CHECK (length(trim(institution)) BETWEEN 1 AND 150), description text CHECK (length(description)<=1000), start_year smallint CHECK (start_year>=1900), end_year smallint CHECK (end_year>=1900), position integer NOT NULL CHECK (position>=0), UNIQUE(professional_id,position), CHECK(start_year IS NULL OR end_year IS NULL OR end_year>=start_year));
--> statement-breakpoint
CREATE TABLE "professional_handles" (canonical_handle text PRIMARY KEY CHECK (canonical_handle ~ '^[a-z0-9._-]{3,30}$'), professional_id uuid NOT NULL REFERENCES "professional_accounts"(account_id) ON DELETE CASCADE, first_reserved_at timestamptz NOT NULL DEFAULT now(), UNIQUE(canonical_handle,professional_id));
--> statement-breakpoint
UPDATE "professional_accounts" a SET public_display_name=v.full_name, years_of_experience=v.years_of_experience FROM "review_decisions" d JOIN "application_versions" v ON v.application_id=d.application_id AND v.version_no=d.version_no JOIN "professional_applications" p ON p.id=d.application_id WHERE a.approval_decision_id=d.id AND d.decision='approve' AND p.account_id=a.account_id;
--> statement-breakpoint
INSERT INTO "professional_specialties" (professional_id,kind,listed_code,position) SELECT a.account_id,'listed',s.code,(s.ordinality-1)::integer FROM "professional_accounts" a JOIN "review_decisions" d ON d.id=a.approval_decision_id AND d.decision='approve' JOIN "professional_applications" p ON p.id=d.application_id AND p.account_id=a.account_id JOIN "application_versions" v ON v.application_id=d.application_id AND v.version_no=d.version_no CROSS JOIN LATERAL unnest(v.specialty_codes) WITH ORDINALITY s(code,ordinality);
--> statement-breakpoint
-- Unique key intentionally aborts migration on case-colliding existing handles. No fabricated history.
INSERT INTO "professional_handles" (canonical_handle,professional_id) SELECT lower(trim(handle)),account_id FROM "professional_accounts" WHERE handle IS NOT NULL;
--> statement-breakpoint
UPDATE "professional_accounts" SET handle=lower(trim(handle)) WHERE handle IS NOT NULL;
--> statement-breakpoint
ALTER TABLE "professional_accounts" ADD CONSTRAINT professional_current_owned_handle FOREIGN KEY (handle,account_id) REFERENCES "professional_handles"(canonical_handle,professional_id);
--> statement-breakpoint
ALTER TABLE "professional_specialties" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "professional_career_entries" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "professional_handles" ENABLE ROW LEVEL SECURITY;
