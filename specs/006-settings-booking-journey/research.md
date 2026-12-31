# Slice 006 research decisions

**Date**: 2026-12-31. Repository-only research. Read root instructions, brief/commission, constitution 1.0.1, approved 006 spec/checklist, 005 specification/data model/lifecycle and acceptance record. A read-only research agent was dispatched under the local Plan workflow's explicit research-agent instruction. No application execution or service access.

## R1 — Existing lock and lifecycle

**Decision**: Reuse `src/lib/availability/write-lock.ts::withProfessionalWriteLock` (parent profile `FOR NO KEY UPDATE`, READ COMMITTED), `booking/repo.ts` parent → slot → booking → attempt/continuation order and post-lock time/authority checks. Extend `booking/lifecycle.ts`, `notice.ts`, `access.ts`, not endpoint-specific transition tables. Preserve DB active-slot uniqueness and immutable evidence in `drizzle/0013_booking_constraints.sql`.

**Rationale**: Settings/reservation/availability/worker races need the same serialization point and current owner/version. A delayed expiry for A cannot release B's slot. Existing lifecycle needs explicit internal actor/cancellation timing/durable receipt-escalation identity additions; those are not already implemented interfaces.

**Alternatives considered**: UI locking, separate settings lock, timestamp-only expiry and standalone slot writes fail the inherited guarantees.

## R2 — Acceptance revision versus payment snapshot

**Decision**: Retain `booking/terms.ts` append-only offer history/tuple. Revision-relevant prices/policies/hold/opt-in update with revision in one transaction. Payment-only edits serialize but do not change acceptance revision. Snapshot current valid methods at creation; add editor version separately for stale saves.

**Rationale**: Q4–Q6/B11 require original instructions for old bookings and no renewed acceptance for payment-only changes. Existing attempt fingerprints/one-booking-per-attempt remain reservation retry identity.

**Alternatives considered**: Live payment reads destroy evidence; using acceptance revision for payment edits contradicts Q6; relaxing the parent lock permits mixed state.

## R3 — Editable profile and canonical handle registry

**Decision**: Add editor values separate from approved evidence. `discovery/repo.ts` currently selects public name/specialties/experience from approved application versions; initialise/fallback from genuine approved values without editing evidence/account identity. One unique canonical handle registry reserves current and historical names through clearing/reclaiming.

**Rationale**: Q1/Q2/Q7/B03 allow immediate professional edits while Q11/B04 require old links and reservations. Onboarding's two-word/1–5-listed rules stay unchanged.

**Alternatives considered**: Editing application versions corrupts provenance; a current-only unique handle allows another professional to claim old links; promoting custom labels into filters contradicts Q10.

## R4 — Private staged upload and full content validation

**Decision**: Authorised direct-to-private-storage staging, then small server finalisation. Read bounded immutable bytes; validate actual JPG/PNG/PDF, readability, no password protection and at most 5,242,880 bytes before locked acceptance. Bind upload to booking/authority, never an arbitrary object path. Reuse `onboarding/storage.ts` adapter patterns, not its authority/document cap.

**Rationale**: Installed Next `app/guides/server-actions.md` documents default 1 MB Action limit; full receipt transport needs explicit design. File start/staging is not acceptance. Long network/parsing work stays outside booking locks; final time after locks decides cutoff. Existing `onboarding/file-check.ts` magic/text checks do not prove full readability/unprotected PDF checks; extend shared server acceptance validation with bounded decoding/parsing and adversarial fixtures. Preserve onboarding's separate 4 MiB rule.

**Alternatives considered**: Default Action upload cannot carry 5 MiB. Increasing one limit does not prove hosting transport support or atomic acceptance. Extension/MIME-only checks are insufficient; application-document admin authority would violate B17.

## R5 — Explicit staff authority and durable facts

**Decision**: Add scoped internal booking-review grant and attributed interventions, separate from generic admin. No internal confirmation or receipt/private-note access. Persist escalation history independently of replaceable receipt clocks; record post-start outcomes without fabricating ordinary cancellation/release. Add guest lookup using existing rate-limit store/key patterns and distinct B28 buckets.

**Rationale**: Current access handles attempt capabilities/confirmed entitlement, not complete guest lookup or explicit internal review. B13–B19 and B28 require real additions. Overdue review is not a pre-start confirmation refusal; start is the strict boundary.

**Alternatives considered**: Blanket admin permission, attestation-as-confirmation, automatic pending-review expiry and matching-contact account attachment conflict with approved scope.

## R6 — Durable outbox and bounded scheduled processing

**Decision**: Transactional domain event plus notification intents; reuse `email/send.ts` transports but add classified results and booking-specific leased claims, retries/deduplication. Reuse `0007_onboarding_cron.sql` pattern (pg_cron/pg_net/authenticated internal route with deployment-managed secret) for bounded shared-lifecycle work at proposed one-minute cadence. `after()` may trigger early draining; scheduled draining supplies recovery.

**Rationale**: `onboarding/notifications.ts` provides transactional enqueue patterns, but its one-try status and boolean send result cannot meet B33 durable/classified retries. No mail while holding booking locks. Two-minute target measures submission, not inbox arrival. Temporary failures use successive 1/5/15/60-minute delays; final failure flags internal follow-up.

**Alternatives considered**: In-memory timers/`after()` alone lose work; SQL-only independent transitions drift from server lifecycle; synchronous mail inside booking transactions couples failures. External send and DB acknowledgement cannot be atomic: stable message identity/provider deduplication where supported reduces ambiguous retries, but no exactly-once inbox guarantee is claimed.

## R7 — Additive compatibility and activation gate

**Decision**: Retain statuses/FKs/immutability/unique indexes; expand schema then update readers/writers, validate and tighten only after compatible mapping. Update Drizzle schema and relevant constraint triggers/harnesses together. Legacy rows lacking original payment snapshots remain explicitly missing, not filled from current Settings; preserve confirmed access and original accepted evidence. Inventory using synthetic fixtures now, authorised environment later.

**Rationale**: Existing schema lacks payment snapshots/receipt history/refund/outbox. Original destinations cannot be reconstructed from today's settings. Legacy remediation, if needed for activation, requires explicit owner disposition after an authorised inventory; no production inventory in Plan.

**Alternatives considered**: Fabricated backfills, deleting history, replaying all old mail and rerunning 005 production migrations are outside scope.

## Research outcome

No unresolved product/technical clarification blocks the Plan. Concrete decoder/SDK integration and worker configuration must be verified against installed APIs during the later authorised stage, including isolated deployed proof of full-size receipt transport. No new package/version upgrade is selected here. Named source/legal/privacy/retention/visual/release gates remain in [source-alignment.md](source-alignment.md); research clears none of them.
