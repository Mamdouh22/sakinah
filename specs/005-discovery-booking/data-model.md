# Data Model: Discovery and Booking

Design only. 005 implementation owns additive migrations/schema changes below; this step writes no migration and applies nothing. Never edit older migrations. No real-project migration without the owner's fresh explicit yes. All test data is synthetic in a designated test database.

## Existing source inventory (002–004)

| Required information | Actual existing storage | Treatment |
|---|---|---|
| Account identity/name/contact/role/language | `profiles`: id, full_name, email, mobile, role, preferred_language | Public name only; contact stays private. `role` feeds existing visibility helper. |
| Professional approval and badge inputs | `professional_accounts`: account_id, approval_decision_id, approved_at, suspended_at, licence_revoked_at | Reuse approved-version badge reader; expose boolean only. Suspension is not a new visibility condition here. |
| Therapist/psychiatrist type | `professional_applications.professional_type`, through approval decision's application | Do not confuse professional type with account role. |
| Specialties/experience/licence | `application_versions`, exact version referenced by approval decision | Specialties/experience public; licence always private. Never choose arbitrary latest application. |
| Slot and closure data | `availability_slots`, `weekly_days_off`, `availability_closures` | Existing UTC slots, states, constraints and lazy Friday/Saturday default unchanged. |
| Two prices, hold hours, short-notice, policy texts | **All missing** | 005 adds columns below; later settings slice supplies real editing. |
| Handle, biography, professional gender | **All missing** | 005 designs columns; gender permitted by constitution v1.0.1; use T006 owner-approved vocabulary. |
| Career, session languages, reviews | No current authoritative storage/provider | Optional public-view fields absent; hide sections, no invented claims/ratings. Later owning slices provide real data. Test view adapters may use clearly synthetic examples. No new review-management schema in 005. |

## Add fields to `professional_accounts`

Reuse its existing `account_id` PK/FK. This avoids duplicate professional identity.

| New column | Type/default | Validation and meaning |
|---|---|---|
| `handle` | nullable text | Store without @, canonical lowercase; unique when present; 3–30 Latin letters/digits/`.`/`_`/`-`. Null uses ID-based public route, never a fabricated handle. |
| `bio` | nullable text | Supplied text 20–600 characters, authored language preserved; null hides section. |
| `gender` | nullable text | Optional professional-only value: exactly `male` or `female`; empty input normalizes to null (not stated). Permitted by constitution v1.0.1; owner-approved vocabulary T006 (2026-12-27). DRAFT Arabic labels «ذكر» / «أنثى» pending copy review; no client gender. |
| `price_individual_minor`, `price_couple_minor` | nullable integer | Each supplied value 5000–500000 piastres and divisible by 100, enforcing whole-EGP 50–5000 rule. No synthetic defaults/backfill for real professionals. |
| `hold_hours` | smallint NOT NULL DEFAULT 24 | Integer 1–72, already decided in brief. |
| `accepts_short_notice` | boolean NOT NULL DEFAULT false | Existing product default, not inferred opt-in. |
| `policy_ar`, `policy_en` | nullable text | At least one nonblank policy required for booking. Display requested-language text when present, otherwise the other, exactly as authored. No invented length limits/legal promises. |
| `booking_terms_revision` | integer NOT NULL DEFAULT 1 | Positive monotonic revision changed with either price, either policy, hold setting or opt-in; future writer locks parent first. No settings UI in 005. |

Completeness rule requires both decided type prices, valid hold/opt-in and at least one policy before offering a production-ready booking. Missing optional handle/bio/gender does not prevent discovery. Rule lives in shared `booking/terms.ts` plus existing/new validation exports, never in page/repository branches. Stage 1 tests complete and incomplete synthetic professionals. Future profile/settings slice owns real value collection and revision-aware writes.

## `bookings` (new)

| Field | Type/relationship | Notes |
|---|---|---|
| `id` | uuid PK | Internal identity, not guest authority. |
| `reference` | text UNIQUE NOT NULL | `TH-` plus five no-lookalike uppercase characters; random generation with bounded collision retry. Shared format rule; never treat code alone as authentication. |
| `slot_id`, `professional_id` | nullable uuid, required uuid | Live slot FK plus professional parent FK; composite FK `(slot_id, professional_id)` to added unique slot `(id, professional_id)` prevents mismatched owner. On slot deletion SET NULL for `slot_id` only; active-status CHECK requires a non-null slot, preventing deletion of an active owner's slot. Terminal history may outlive an open slot's deletion. |
| `original_slot_id` | uuid NOT NULL, immutable snapshot | Original identity retained without a cascading FK, alongside session start/duration snapshots. Never used as current ownership after live slot deletion. |
| `client_account_id` | nullable uuid FK profiles, RESTRICT | Null means guest. From authenticated client session or verified specific attachment only, never browser-supplied identity. No cascade deletion of booking history; deletion policy awaits owner. |
| `client_name`, `client_email`, `client_mobile` | text NOT NULL | Shared name/email/mobile normalisation; booking contact snapshot independent of later account edits. |
| `session_type` | individual/couple discriminator | Required; selects authoritative price. |
| `price_minor` | integer NOT NULL | Same piastre bounds/integrality; immutable snapshot. No ledger accrual. |
| `policy_snapshot`, `policy_language`, `policy_accepted_at` | text, ar/en, timestamptz NOT NULL | Exact accepted professional text plus separately versioned mandatory floor as displayed. |
| `mandatory_floor_snapshot`, `terms_revision` | text, integer NOT NULL | Capture full accepted terms evidence, including fixed platform floor; retain after settings changes. |
| `data_consent_snapshot`, `data_consent_version`, `data_consent_language`, `data_consent_accepted_at` | required text/text/ar-en/timestamptz | Independent consent evidence; draft version clearly labelled in tests. Account terms timestamp cannot substitute. Production consent requires approved text/config. |
| `notes` | nullable text | At most 500 characters; private to owning professional. Omit even from client/guest summary response and logs. |
| `status` | enum NOT NULL | awaiting, review, confirmed, rejected, expired, cancelled. 005 creates awaiting only; shared lifecycle defines later events. |
| `notice_class` | standard/short_notice | Immutable creation classification. |
| `hold_hours_snapshot` | smallint NOT NULL | Valid 1–72 configuration at creation. |
| `created_at`, `updated_at` | timestamptz NOT NULL | Creation sampled after locking; update from injected clock. |
| `configured_hold_expires_at` | timestamptz NOT NULL | Created + elapsed configured hours. |
| `upload_cutoff_at` | timestamptz NOT NULL | Actual displayed hold/payment cutoff. See lifecycle contract; not unconditional release of review. |
| `standard_review_deadline_at` | nullable timestamptz | Session minus 12 elapsed hours for standard; null for short notice. |
| `receipt_uploaded_at`, `review_due_at`, `escalate_at` | nullable timestamptz | 006 sets atomically on accepted upload using shared notice calculator. Null on creation. |
| `session_starts_at_snapshot`, `duration_minutes_snapshot` | timestamptz, smallint | Actual selected slot, duration 30–120; immutable booking summary. |
| `session_link` | nullable text | 006 confirmation requires valid https URL; never public discovery data. |
| `version` | integer NOT NULL DEFAULT 1 | Monotonic compare-and-set for stale jobs/retries. |
| `attempt_id` | uuid UNIQUE NOT NULL, FK booking_attempts | One successful booking per attempt. |

Checks: active status requires non-null `slot_id`; required consent/acceptance evidence nonblank/non-null; price bounds/divisibility; notes length; enum domains; upload cutoff > creation and < session start; confirmed requires non-null HTTPS link. Full URL validation remains shared, not just prefix SQL. Immutable snapshots cannot be overwritten by lifecycle/attachment writes; tests assert unchanged values. Use PostgreSQL column-specific SET NULL on the composite FK so professional identity stays required; verify support on the designated test server before implementation migrations are finalised.

**FR-010 authoritative database constraint:** partial UNIQUE index `bookings_one_active_per_slot` on `(slot_id)` WHERE `status IN ('awaiting','review','rejected','confirmed')`. This includes pending/rejected receipts until explicit release, excludes cancelled/expired history, and has no `now()` predicate. Test with direct concurrent SQL inserts as well as repository calls. A named unique violation maps to unavailable-slot, not all database errors.

Other indexes: `(professional_id, session_starts_at_snapshot)`, `(client_account_id, created_at)`, and `(status, upload_cutoff_at)` for 006 processing. Existing availability overlap EXCLUDE remains. RLS enabled without policies; server DB access only.

## `booking_attempts` (new, private)

| Field | Type/nullability/relationship | Constraint and meaning |
|---|---|---|
| `id` | uuid PK NOT NULL | Server-issued attempt identity; never authority alone. |
| `capability_hash` | text UNIQUE NOT NULL | Hash of opaque capability; never raw secret/contact-derived. |
| `professional_id` | uuid NOT NULL FK profiles(id), RESTRICT | Durable owner; agrees with selected slot and resulting booking. |
| `slot_id` | nullable uuid FK availability_slots(id), SET NULL | Live selection; no hold. |
| `original_slot_id` | uuid NOT NULL, no FK | Immutable selected identity survives deletion. |
| `initiating_client_account_id` | nullable uuid FK profiles(id), RESTRICT | Server-derived verified client, otherwise capability authority. |
| `locale` | text NOT NULL | ar/en. |
| `offers` | jsonb NOT NULL | Append-only map keyed by server-issued UUID offer ID. Each immutable tuple has positive professional revision, individual/couple type, integer price under the professional price constraints, exact nonblank policy text and ar/en language, mandatory-floor text/version, and consent text/version/ar-en language. No client-authored tuples; no overwriting a version. |
| `current_offer_id` | uuid NOT NULL | Must identify an entry in offers; each creation/refresh appends a fresh ID. Validate map/ID consistency through shared terms rules. |
| `input_fingerprint` | nullable text | Null before success; immutable normalized successful submission fingerprint including acceptedOfferId, contact, type, notes and independent ticks. Exact retry must match. |
| `created_at` | timestamptz NOT NULL | Explicit injected UTC creation instant. |
| `updated_at` | timestamptz NOT NULL | Explicit injected UTC update instant; does not extend a hold. |

Before booking, the attempt stores selection and immutable offer versions. Before submission it is a selection/offer, **not a hold**. Successful booking links through unique `attempt_id`; maintain input fingerprint for exact replay versus changed-input refusal. Authorisation uses initiating verified client or capability, never attempt ID alone. A tampered/reused attempt from another caller returns generic denial. Capabilities use established secure random/hash libraries, HttpOnly/Secure/SameSite cookie transport, never URL/contact-derived secrets. No new retention duration invented; owner privacy policy governs cleanup before production.

No successful retry re-evaluates a new hold: return the authorised original summary/current state and original cutoff. If an old booking expired, retry does not reopen it; a new explicit attempt is needed.

## `booking_continuations` (new, private)

| Field | Type/nullability/relationship | Constraint and meaning |
|---|---|---|
| `id` | uuid PK NOT NULL | Server-issued identity. |
| `secret_hash` | text UNIQUE NOT NULL | Opaque capability hash, never raw secret. |
| `attempt_id` | uuid NOT NULL FK booking_attempts(id), RESTRICT | Exact authorised selection context. |
| `booking_id` | nullable uuid FK bookings(id), RESTRICT | Null for selection-only return; otherwise must match attempt's booking. No cascade. |
| `locale` | text NOT NULL | ar/en; destination derived from this authorised context via allowlist, never arbitrary URL. |
| `signup_account_id` | nullable uuid FK profiles(id), SET NULL | Exact account after signup; never guessed by contact. Existing unconfirmed-account cleanup may remove it without deleting the guest booking/continuation; no new retention rule. A null account cannot authorise token-based attachment. |
| `confirmation_token_id` | nullable uuid UNIQUE FK account_tokens(id), SET NULL | Exact issued confirm_email token; account must equal signup_account_id. Replacement binding and token invalidation atomic. |
| `state` | text NOT NULL DEFAULT pending | pending/consumed; consumed means the attachment/return claim completed, not merely email confirmation. |
| `confirmation_consumed_at` | nullable timestamptz | Injected time of successful exact token consumption; set in the token-consume transaction, cleared when authorised resend binds a new token. Never itself proof of provider verification. |
| `created_at` | timestamptz NOT NULL | Explicit injected UTC creation instant. |
| `updated_at` | timestamptz NOT NULL | Explicit injected UTC update instant. |
| `consumed_at` | nullable timestamptz | Null while pending, injected UTC claim completion time when consumed. |

All FK deletion behaviours above preserve booking history; retention periods remain owner decisions. Persist server context for selection-return or guest-reservation-return. At booking-origin signup, bind the exact newly issued confirm_email token ID to the exact capability-authorised continuation. Token/account equality is checked on the server. Confirmation email carries only the existing confirmation token; its exact ID resolves one continuation across devices, never an account/email search or latest-booking guess. On a capability-authorised resend, replace the binding with the newly issued token ID while invalidating the old one under existing token semantics. Other continuations are not implicitly claimed or rebound. A consumed valid confirmation establishes that continuation's private return context in the receiving browser; still require sign-in and verified email before attachment.

For an existing account, neutral signup does not mint/bind a token for a guessed contact; ordinary sign-in retains the caller's specific original capability/context. Multiple pending reservations require their respective contexts, never a sweep. Existing confirmation token expiry/single-use semantics remain unchanged. Consume claim atomically; replay returns same owned result, never reassigns another client's booking. Deletion/retention follows the owner decision, not invented time periods. Follow the exact token transaction/lock-order and failure-recovery protocol in [interfaces](contracts/interfaces.md). Stage 4 tests multiple pending continuations, replacement token, wrong token/account, cross-device confirmation and explicit existing-account return.

## Lifecycle and migration boundaries

[Lifecycle contract](contracts/lifecycle.md) is the sole event mapping shared with 006. New migrations are additive after current 0009: schema first, hand-written constraints/indexes second as needed. No migration numbering is reserved before implementation. Do not add RLS policies, scheduler/Vault secrets, real fixtures or payment storage. Current slot owner is the booking selected under the active-owner constraint while slot is locked; no second independent active-owner flag.

Deleting an open slot with only terminal booking history retains that history and snapshots while nulling its live slot reference. This preserves existing 004 open-slot deletion without inventing a retention policy or cascading booking deletion. Stage 1/2 tests cover this and direct attempted deletion with an active booking; the latter must fail even if slot state was corrupted. The active-owner index excludes terminal history; a deleted historical slot cannot be reactivated by a stale lifecycle event.
