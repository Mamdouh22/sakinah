# Slice 006 data model

Design only; logical names below may be translated into repository naming during authorised implementation. Existing keys, enums and ownership/FK protections remain. All writes use server authority; tables remain unavailable to browser DB clients. No ledger entities or financial postings.

## Phase 1 — Professional editors and creation-time evidence

### Professional editor values

Extend `professional_accounts` with `public_display_name`, editable `years_of_experience`, optional format-valid InstaPay/Vodafone Cash destinations and an `editor_version` for optimistic saves. Existing bio/gender/handle/prices/policies/hold/opt-in/`booking_terms_revision` remain. Keep `profiles.full_name`, approval decision, application versions, role and badge/licence provenance untouched.

Persist ordered specialties as professional-owned entries: `professional_id`, stable entry ID, `kind` listed/custom, nullable listed code, custom label when custom, chosen position. At least one total, no maximum. Listed codes reference the existing list; custom trimmed labels are 1–100 characters, Arabic/Latin letters/digits/spaces/punctuation, plain text. Collapse exact/case-only trimmed labels; preserve first custom spelling unless that same label was explicitly selected as listed. Never infer semantic equivalence or promote custom entries into filter choices. Preserve existing directory combined-filter matching/order; text search additionally reads custom labels.

Persist `professional_career_entries`: ID, professional ID, education/work kind, trimmed title and institution/employer (each 1–150), optional trimmed description (at most 1,000), nullable whole start/end year, chosen position. Years are 1900 through current Cairo calendar year; end >= start if both supplied. Missing end is not “Present.” Reorder/content save is atomic for the submitted editor section.

Public name: 3–100 Arabic/Latin letters/spaces, single words allowed. Experience required whole 0–60, blank never zero. Optional bio trims, blank clears, otherwise 20–600 plain-text authored characters. Optional professional gender retains existing male/female/unstated values; no client gender. Policies preserve exact authored wording/line breaks, at most 5,000 per language; whitespace-only absent. At least one policy and both whole-EGP prices 50–5000 are booking prerequisites. Store prices as 5,000–500,000 integer piastres divisible by 100. Hold whole 1–72, default 24; short notice default off. Blank booking prerequisites may persist in drafts; malformed nonblank values roll back all submitted settings.

InstaPay (B09, clarified 2027-01-01): trim ordinary surrounding whitespace; nonempty prefix, exactly one @ and exactly case-insensitive `instapay` suffix. Reject internal whitespace, invisible characters, payment URLs and any value containing `/`, with or without `https://`; no invisible stripping/URL extraction/provider alphabet/100-character cap. Vodafone Cash uses existing Egyptian phone normalisation (local/+20, Arabic/Persian digits and formatting). Both validate format only, not existence/ownership/activity. At least one valid method is required at reservation; show/save configured valid methods only.

### Canonical handle ownership

`professional_handles`: canonical lowercase handle primary/unique key, owning professional ID, first reservation time. Include current and historical handles in the same namespace. Current handle is nullable and references a handle owned by that professional; 3–30 Latin letters/digits/period/underscore/hyphen, stored without @. Clearing uses ID-based profile route; reclaiming an owned prior handle is allowed. Renames never transfer historical ownership. DB uniqueness protects simultaneous claims by different professionals; parent lock protects same-owner edits. Every redirect/retrieval checks current public visibility before disclosing profile data.

### New booking payment evidence

Add immutable `payment_instructions_snapshot` to each newly created booking: snapshot schema version and configured valid methods/destinations. It is populated from the settings read under the same parent lock and transaction as reservation, never from the open form/query string. No payment acceptance checkbox is introduced. Payment-only settings changes leave the existing offer/reacceptance tuple unchanged. Both prices/policies, hold/opt-in remain acceptance-revision-relevant, with atomic same-transaction revision increase.

Keep price, policy/floor/version/language, separate consent/version/language/acceptance, original hold/cutoff/notice class/session/duration and existing attempt evidence immutable. No booking-evidence immutability trigger exists in `drizzle/` at the 604e54c baseline. Create one in a new migration (T017), protecting all accepted evidence including `payment_instructions_snapshot`, while keeping lifecycle fields mutable and preserving nullable terminal-slot deletion behavior. Do not edit old migrations or fabricate legacy evidence. Verify permitted lifecycle changes and refused evidence changes in `tests/unit/booking/schema.test.ts`. An editor-version increment is distinct from acceptance revision. A no-op retry changes neither accepted terms nor revision.

## Phase 2 — Receipts, decisions and outcomes

### Receipt upload attempt and accepted receipt version

`booking_receipt_uploads`: opaque attempt ID, booking ID, submitting authority binding, unique server-chosen private object key, expected booking version, idempotency key/content identity, staging/finalisation state and timestamps. One object/file per attempt. Staging success grants no review status. Only the server may attach an accepted object. Restrict uploads to create-only bytes; a completed accepted object cannot be overwritten. Private abandoned attempts never appear in ordinary review.

`booking_receipts`: ID, booking ID, immutable object identity, actual validated content type/byte count, complete server-acceptance instant, acceptance event ID and receipt sequence. File: exactly one readable JPG/PNG/PDF, nonempty and <= 5,242,880 bytes, not corrupt/unsupported/password-protected. Add current receipt ID on booking and store latest rejection/review reference as mutable lifecycle state; FK must bind receipt to the same booking. Accepted prior versions remain private under B27 pending approved retention; no invented deletion duration or new historical viewer.

Atomically write accepted receipt/current pointer, booking `review`, held slot, `receipt_uploaded_at`, due/escalation instants and event/outbox. Use authoritative time after validation and lock acquisition, strictly before original cutoff. Unique booking/idempotency identity returns an accepted result/current state on exact replay; conflicting content under the same key refuses. Current receipt sequence/version prevents stale review decisions from acting on a replacement.

`booking_review_decisions`: ID, booking ID, current receipt ID, actor professional ID, decision/time, rejection reason where applicable, saved expected version. Rejection reason trims to 10–500 plain-text characters, page-only after access checks. Confirmation requires current review/current owner, valid per-booking HTTPS link, and complete decision strictly before start. Only owning professional confirms/rejects. Retain decision history without changing accepted receipt/evidence.

### Staff capability, timeline and escalation

`internal_booking_review_grants`: internal account ID, explicit scope, granting actor/time, optional revocation. A server check requires an active explicit grant and appropriate escalation/dispute context in addition to internal identity. No generic-admin fallback. Provisioning is a restricted operational step in later authorised work, not public signup or a receipt-access grant.

`booking_disputes` (B35, 2027-01-01): ID, booking ID, requesting party (client/guest or owning professional), subject, recording staff actor and authoritative UTC recording time. Either party may contact existing support; only explicitly authorised booking-review staff record the dispute after checking booking/requesting-party context. The persisted record supplies the dispute context for B13–B15 intervention. An entitled client's dispute of a refund report also opens this context, linked to that report and attributed to the client response; it has no staff recorder, so the recording staff actor is empty. Staff-recorded support disputes require the recording staff actor. Support contact alone grants no role. No self-service dispute form. B16/B17 still forbid internal force-confirm and receipt/private-note access. T033 owns storage/relationships, T057 the staff action and T052 the tests.

`booking_events`: stable event ID, booking ID, event type, authoritative time, actor identity/type, associated version/receipt/outcome, safe structured facts. Unique logical identity prevents repeated events for the same transition. Store attributed internal interventions and permitted professional findings/attestations separately from receipts/private notes; event projections must not leak them.

Persist escalation raised time/reason/event independently of current receipt `escalate_at`/`review_due_at`. New accepted replacements can update short-notice clocks but cannot erase a raised escalation. Session-start unresolved is a durable attributed/system event and displayed condition of `review`, not automatic confirmation/cancellation/expiry. Staff resolution after start does not introduce a new terminal status or automatically release the held slot; unsupported resolution transitions require an approved policy rather than inference.

### Cancellation and refund facts

`booking_cancellations`: booking ID, actor kind/ID (or entitled guest context), authoritative UTC time, optional client/guest reason up to 500; professional/internal reason trimmed 10–500. Preserve facts after cancellation. Professional notice classification uses elapsed saved start minus cancellation time: <=12 hours late, >12 hours satisfies that cutoff for future billing. No ledger/reversal/penalty is applied here.

`booking_refund_obligations`: booking/event ID, cause, saved policy/floor references, amount when known through mandatory floor or recorded manual review, recording actor/time, review status. Mandatory full-refund causes are professional cancellation, session start without confirmed payment, unresolved rejected receipt before session, and Sakinah failure preventing session. Client cancellation uses saved policy reviewed manually. Do not automatically interpret policy prose or invent tiers/deadlines; an unreviewed obligation is not zero.

B36 (2027-01-01): create an obligation only when the booking has at least one server-accepted receipt, including one later rejected; current review/confirmed status is not required. Without such a receipt, record only cancellation/expiry and direct a client claiming payment to existing support. A payment claim or abandoned/staged upload alone is insufficient. Expiry of a rejected booking with accepted receipt history records the mandatory full-refund obligation atomically with expiry (T063); preserve the distinct facts and B35/B16/B17 support limits.

`booking_refund_reports`: obligation/booking ID, professional reporter, integer-piastre reported amount, transfer date and optional reference, recorded time. A report is not verified payment. Append separate client acknowledgement/dispute records and explicitly authorised staff dispute outcomes, each attributed/timestamped. Preserve prior reports/outcomes; no update erases what was reported. Staff outcomes cannot imply receipt viewing or Sakinah executing transfers. Insufficient receipt-dependent evidence remains unresolved.

### Guest lookup controls

Reuse server rate-limit storage/key handling for distinct booking-lookup combination/origin buckets. Combination is normalised reference + booking email OR phone using existing normalisation; origin uses existing trusted origin extraction. Persist failure-window/paused-until data with atomic counters. Within 15 minutes, 5 combination failures or 20 origin failures trigger 15-minute pause, including for nonexistent bookings; matching requests cannot bypass a pause. No raw contact data in logs/public errors. Successful lookup establishes booking-scoped server authority without account attachment or lifetime extension; lost-reference help stays human-only.

### Event outbox and timed-work records

`booking_notification_outbox`: unique event ID + message type + recipient role/identity, booking ID, status, stable delivery identity, attempt count, next attempt time, lease/claimed-until, submitted time, safe failure class and final-follow-up flag. Client destination is saved booking email; resolve professional's current verified email at dispatch and configured review inbox for internal. Retain intended recipient role and actual dispatch outcome without exposing contacts in logs. No receipt/rejection-reason/private-note payload in outbox email templates. Confirmation alone includes approved joining link.

Worker claims are bounded/leased and recoverable after crash. Separate due-booking candidate scan from locked lifecycle decision. Index awaiting/rejected cutoff, review escalation/due/start and outbox next-attempt/status. Expiry/escalation/event uniqueness provides safe overlap/retry. Temporary mail delays are successive 1/5/15/60 minutes; final follow-up is persisted, not an assumed successful email through a broken channel. No schema introduces financial accounting balances.

## State transitions and invariants

| Event | Eligible prior state | Paired result / constraint |
| --- | --- | --- |
| Reserve | Open, eligible, accepted current offer/consent, complete settings/method | awaiting/held, immutable evidence and instructions copied; one active booking per slot. |
| Accept initial/replacement receipt | awaiting or rejected / held, entitled, complete acceptance < original cutoff | review/held, current receipt and clocks/event atomically selected. |
| Reject current receipt | review/held, owning professional | rejected/held; reason; no cutoff renewal. |
| Confirm current receipt | review/held, owning professional, HTTPS, now < start | confirmed/confirmed; joining entitlement. |
| Expire | awaiting/rejected current owner, cutoff reached, no pending review | expired/open; expected version/ID predicates; rejected expiry records mandatory full-refund obligation when server-accepted receipt history exists (B36), otherwise expiry only. |
| Escalation/start unresolved | review/held | review/held; raise once, unresolved at start/full-refund obligation; no auto-release/confirm. |
| Explicit cancel | active current owner, permitted actor/state/time/reason | cancelled/open atomically; immutable evidence retained. |
| Staff post-start resolution | permitted review/dispute context | Attributed outcome/refund record; no ordinary cancellation or inferred release. |
| Replay/stale/terminal | mismatched current owner/version, wrong state or repeated event | Authorised saved result or refusal/no-op; never releases a newer owner. |

## Existing-data and rollout compatibility

1. Add nullable/editor/version and separate tables without rewriting 005 evidence. Seed editor values only from genuine approved application versions; keep historical evidence/account name unchanged. Seed known current handles into the global registry; collision must block migration for review, not steal/rename a handle. No unknown historical handles invented.
2. New writers create payment snapshots and enforce prerequisites before reserving. Legacy missing instructions remain explicitly unknown: no live-settings fallback. Status/history/confirmed entitlement continue to work. Paid clients retain eligible receipt rights under original deadlines; support follows existing authority. Any activation/remediation decision for affected legacy rows requires explicit owner disposition after an authorised inventory.
3. Preserve statuses, IDs, original slot identity, nullable terminal-slot behavior, FK restrictions and active-slot index. Do not backfill old confirmations, receipts, events or emails from assumptions. Test synthetic pre-006 awaiting/review/rejected/confirmed/terminal rows, including deleted terminal slots and stale jobs.
4. Update schema, immutable-evidence/terms-revision triggers and test harness definitions together; do not rerun or rewrite historical migration files. Phase 1 expands storage/creation, Phase 2 adds receipt/outbox/outcome writes. Tighten new-row constraints without requiring fabricated old evidence. Future migrations are separately authorised/tested work, not executed here.
5. Retention/deletion remains gated for all six categories. B27/B34 authorise neither indefinite storage nor deletion jobs in 006. Existing seven-day unconfirmed-account cleanup, upcoming-session deletion block, restrictive evidence relationships and private recovery archive remain intact.
