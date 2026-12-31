# Implementation Plan: Professional Settings and Payment & Booking Journey

**Feature**: `006-settings-booking-journey` | **Git branch**: existing `master` | **Date**: 2026-12-31
**Input**: [approved spec](spec.md), [requirements checklist](checklists/requirements.md), owner approval for Plan only.
**Status**: Planning complete for owner review. One plan, two future implementation phases. No implementation or release approval; no Tasks created.

## Summary

Phase 1 supplies genuine professional Settings and public-profile editors. Phase 2 completes payment, private receipt review, professional confirmation, cancellation/refund records, tracking, timed processing and mandatory service notifications. Reuse the existing booking/availability foundation; booking remains disabled pending separate release approval.

Q1–Q14/B01–B34 and the integrated spec are the scope baseline. Historical “stop before Plan” text describes earlier turns; the current instruction authorises planning only. CHK001 and CHK016 stay unchecked as documented exceptions for required engineering detail: the shared lock and atomic terms-revision update must remain visible. They are neither product unknowns nor constitutional waivers. The other 14 items remain the approved requirements assessment.

## Technical Context

**Language/Version**: Existing TypeScript (`^6.0.3` declaration), Node `>=22.12.0`; use installed lockfile versions, no upgrade proposed.
**Primary Dependencies**: Existing Next.js App Router (`^16.5.1` declaration), React, next-intl, Tailwind, Drizzle/Postgres, Supabase auth/storage, Resend. Declarations describe the repository, not a new installation.
**Storage**: PostgreSQL and private Supabase Storage; additive profile/payment, receipt/version, intervention/refund, lookup and durable event/outbox records. No ledger tables/writes.
**Testing**: Vitest and isolated database harnesses; targeted Playwright Chromium through the repository runner. No application tests run during Plan.
**Target Platform / Project Type**: Responsive bilingual web application; Arabic default; UTC elapsed-time rules, Cairo display, integer piastres.
**Performance Goals**: Approved email submission target within two minutes of authoritative event, not inbox delivery; 60-second receipt-view links. Proposed one-minute bounded worker cadence supports deadlines/outbox. No invented throughput target.
**Constraints**: Complete server receipt acceptance strictly before original cutoff; 5,242,880-byte cap; shared parent lock; atomic terms/revision and booking/slot writes; immutable snapshots; database reservation uniqueness; professional-only confirmation; no internal receipt access; confirmed entitlement independent of visibility/billing.
**Scale/Scope**: US1–US6, FR-001–018, SC-001–010. Slices 001–005 remain dependencies. B34 and other approved deferrals remain excluded.

Installed Next guides read: `node_modules/next/dist/docs/app/guides/server-actions.md` and `app/getting-started/route-handlers.md`. Actions are untrusted POST entry points with a default 1 MB body limit. Receipt bytes use private staged direct upload plus small authorised finalisation requests; private reads remain uncached and request-authorised. Re-read relevant installed guides before application code.

## Constitution Check

Constitution **1.0.1** checked before research and after design. Pass describes the design, not implemented acceptance.

| Rule | Pre-research | Post-design requirement/result |
| --- | --- | --- |
| I Bilingual/RTL | Pass | Pass: bilingual neutral translation-file UI/errors/email, Western digits; authored content preserved; no client gender. |
| II Responsive | Pass | Pass: six locale/width cells at 360/768/1280, touch/no page scroll; owner visual acceptance still required. |
| III Money/time/ledger | Pass | Pass: piastres/UTC/Cairo DST, immutable evidence; ledger excluded. |
| IV Confirmed protection | Pass | Pass: settings/availability/billing/visibility cannot destroy confirmed status/time/link. Explicit permitted cancellation is a separate event. |
| V Server privacy | Pass | Pass: every read/write/link authorised, private objects and 60-second links; staff timeline/findings only, no receipt/private-note bytes. |
| VI Shared validation | Pass | Pass: extend `src/lib/validation`; distinct Settings rules preserve onboarding validation. |
| VII Design-system only | Pass | Pass with gate: existing tokens/controls only; frozen references unchanged. Missing required patterns require an approved design path before affected UI work. |
| VIII Accessibility | Pass | Pass: labels, keyboard, focus, logical layout, 44px targets. |
| IX Tested rules | Pass at design | Pass at design: [quickstart](quickstart.md) maps future targeted checks; no implementation acceptance claimed. |
| X Source first | Pass for gated plan | Pass for gated plan: [source register](source-alignment.md) blocks affected implementation until live sources are reconciled. No source reconciliation claimed complete. |
| Stack / DB uniqueness / server authority | Pass | Pass: existing stack, active-slot uniqueness, server-only authority; RLS remains defence rather than permission logic. |
| Workflow / legal gates | Pass | Pass: stop after Plan; C/P/R, source, legal, visual and separate release gates remain. |

**Result**: No proposed constitutional violation or amendment. Source-X compliance remains an explicit implementation prerequisite. No technical clarification blocks this Plan. Open legal/content/retention/release decisions are named gates rather than invented defaults. CHK001/CHK016 are spec-format exceptions only.

## Implementation phases and dependencies

Spec Kit research/design outputs are `research.md`, `data-model.md`, `contracts/` and `quickstart.md`. The following implementation phases belong to **one Slice 006**, not separate features. Later Tasks should divide them into reviewable stages. When implementation is separately authorised, each stage runs only its targeted tests, commits and stops for owner review. This Plan turn performs none of those actions.

### Phase 1 — Professional Settings and public-profile editors

**Dependencies**: 001–005 roles/approval provenance, tokens/shared validation, discovery, reservation offers/attempts, lock/ownership constraints. Reconcile source items S01–S04 before affected code. Establish approved-data mapping with local schema and synthetic fixtures; no real-data access implied.

**Data/interfaces**: Separate editable display name/specialties/experience from account/application evidence; ordered career entries and canonical handle ownership/history; payment destinations and existing booking settings. Upgrade `/pro/profile`, `/pro/settings`, public profile/search. Extend reservation creation now to enforce complete prerequisites and snapshot current valid payment instructions for Phase 2. See [data model](data-model.md), [settings contract](contracts/settings.md).

**Concurrency**: Reuse `withProfessionalWriteLock` before protected reads; preserve parent → slot → booking → attempt/continuation lock order where needed. Write both prices/policies, hold/opt-in changes and terms revision in the same transaction. A malformed nonblank value rolls back the whole save. Payment-only edits serialize through the same parent but do not invalidate policy/data acceptance. Recheck time/eligibility after waiting; retain DB uniqueness and reservation replay identity. Incomplete drafts create no new bookings/holds.

**Authority**: Only owning approved professional edits. Role, approval, badge/licence evidence, account name and historical application evidence remain protected. Public queries select only permitted fields. Licence changes go through existing support/internal review; dedicated workflow deferred.

**Failure/retry**: Validation/handle conflicts preserve all prior fields/revision and show shared bilingual errors. Compare editor version before saving; stale edits require refresh/review rather than silent overwrite. An uncertain response is resolved by reread; an identical repeated save does not advance terms revision again. Reservation retries return their existing authoritative booking where applicable, never substitute current destinations into old evidence.

**Verification/exit**: US1.1–44, US2.1–29; FR-001–005 and creation-time FR-006 plus FR-016–018; SC-001/002 and phase-specific SC-009/010. Quickstart V1–V3 covers field bounds, independent name/evidence, custom-only/mixed/>5 specialties and duplicate rules, Cairo years/order, handle clear/reclaim/rename races, incomplete/malformed saves, settings-versus-reserve in both orders, acceptance semantics and unchanged confirmed access. Owner reviews Phase 1 before Phase 2; booking remains disabled.

### Phase 2 — Payment & Booking Journey

**Dependencies**: Accepted Phase 1 editors/creation gates/snapshots; S05–S09/S12 reconciliation before affected code, plus S11's live-source recording before cancellation-cutoff classification; existing lifecycle/access/continuation and isolated test harness. Add explicit internal capability, receipt namespace, durable event/outbox and authenticated worker boundary. Legal/copy/retention decisions remain release blockers.

**Data/interfaces**: Private upload attempts/accepted receipt versions/current pointer; review decisions; cancellation actor/time/reason; separate refund obligation/report/client response/staff outcome; intervention audit; guest lookup failures/pauses; event/outbox records. Add specific payment/status routes, owned client list/detail, professional review/detail, guest lookup and minimal capability-gated escalation/dispute view. See [journey contract](contracts/booking-journey.md) and [notifications](contracts/notifications.md).

**Authority**: Entitled client/guest sees its booking/instructions/status and uploads proof. Owning professional alone views receipt bytes and confirms/rejects. Upload authority grants no receipt-view authority. Explicit internal booking-review permission allows attributed cancellation/resolution only within escalation/dispute handling; generic admin is insufficient. No internal force-confirm, attestation-as-confirmation or private receipt/note access. Ordinary client/professional cancellation is before start; post-start staff outcome is a separate record, not a synthetic late cancellation/release.

**Failure/retry/timing**: Stage one immutable file privately, validate readable supported content/size, then lock and recheck authority/state/time for complete acceptance. Atomically persist receipt/current pointer/review clocks/event. Exact accepted retry returns saved result/current state without a new clock/event, including after cutoff. Storage/validation failure leaves current receipt/booking unchanged. All decisions and workers use shared lifecycle plus expected version/current owner. Awaiting/rejected may expire; review stays held and escalates. At start unresolved review cannot confirm/join and shows applicable full-refund obligation; existing confirmation remains accessible. New replacements use approved clocks without erasing raised escalation. Outbox retries never change booking state/deadlines.

**Verification/exit**: US3–US6, FR-006–018, SC-003–010. Quickstart V4–V8 covers byte/content/cutoff/link boundaries; confirm/reject/cancel/expiry races and stale release after rebooking; DST/notice/replacement clocks; guest neutral 5/20 thresholds; all mandatory refund cases/manual policy review and role-separated facts; specific-booking navigation; exact email matrix/redaction/retries/final failure. Full `npm run check` runs once at slice end only (earlier solely for a demonstrated cross-stage regression), with targeted Chromium separately. Tests are future work, not run by Plan.

## Source alignment and outstanding owner decisions

[source-alignment.md](source-alignment.md) records owning documents, approved decisions and reconciliation deadlines. Do not reopen settled name/specialty/payment, internal authority, 5 MiB, notification, day-3 or exactly-12-hour decisions. Billing reconciliation/financial effects remain outside 006; record cancellation facts only, no ledger.

Still requiring owner/legal/content decisions: final legal/professional/accountant-reviewed text, privacy/consent purposes including hosting abroad, all six retention/deletion categories, exact bilingual refund wording, any future process requiring staff receipt viewing, actual six-cell visual acceptance, and separate release/enablement. Any legacy booking missing original payment evidence requires an explicit remediation/activation disposition; do not fabricate a backfill. Receipt-dependent disputes remain unresolved under current authority pending an approved process. These are operational/release gates, not reopened B01–B34 product clarifications.

## Project Structure

```text
specs/006-settings-booking-journey/
  spec.md                         # approved; unchanged
  checklists/requirements.md      # unchanged; 14/16 + exceptions
  plan.md
  research.md
  data-model.md
  source-alignment.md
  contracts/settings.md
  contracts/booking-journey.md
  contracts/notifications.md
  quickstart.md
```

Future code remains in the existing single Next app: `src/app/[locale]/(professional)/pro/{profile,settings,bookings}`, public `reserve`, client and admin route groups, `src/app/api`, `src/components`, `src/lib/{booking,availability,discovery,validation,db,email,rate-limit}`, root `messages`, `drizzle`, `tests/unit`, `tests/e2e`. Proposed editor modules may use `src/lib/professional`; receipt/refund/job/outbox modules extend `src/lib/booking`. Contract paths are planned, not claims of implemented endpoints.

## Complexity Tracking

No constitutional exception. Private staging is necessary because storage and DB acceptance cannot share a transaction and default Actions cannot carry the approved receipt size. Durable outbox/event identity handles restarts; `after()` alone cannot. Separate editor data/handle registry protects approved evidence and old links. None introduces a ledger or new stack.

## Completion boundary

Local setup completed. Its JSON `BRANCH` is logical feature selection `006-settings-booking-journey`; it did not check out a branch. Actual branch remains `master`. No `.specify/extensions.yml` exists; pre/post hooks do not apply. Artifacts are ready for owner review, then separately authorised `/speckit.tasks`; Tasks must carry source gates and stage stops. No code, app tests, migrations, production access, deployment, enablement, commit or push occurred.

Document-only validation passed for artifact links, template placeholders, code fences and whitespace. All eight planning artifacts exist; `tasks.md` is absent. Original spec/checklist and governing documents remain unchanged; the feature directory was already untracked before planning.
