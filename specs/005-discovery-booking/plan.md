# Implementation Plan: Discovery and Booking

**Branch**: `master` | **Date**: 2026-12-27 | **Spec**: [spec.md](spec.md)

**Workflow**: `.claude/skills/speckit-plan/SKILL.md`; Phase 0 research and Phase 1 design only. Setup returned feature identifier `005-discovery-booking`, not a new Git branch. No extensions file or before/after hooks exists. This commit contains no tasks, application code or migrations. No database was accessed.

## Summary

Build discovery, profiles, slot selection and guest/client reservation, ending at an `awaiting` booking with a `held` slot and an accurate reference/deadline summary. Slice 006 owns payment, receipts, status/tracking, expiry, notifications and confirmation. Production booking stays disabled until the prerequisites below are complete.

Close slice 004 B-02 by serialising conflicting writes on the same existing `profiles(id)` row with `SELECT ... FOR NO KEY UPDATE`, before any protection/eligibility read. Both booking and slice 004 closure/day-off transactions explicitly take this self-conflicting lock. It permits the key-share foreign-key checks of unrelated child inserts; see PostgreSQL [row-lock compatibility, Table 13.3](https://www.postgresql.org/docs/current/explicit-locking.html#LOCKING-ROWS). Separately, a partial unique index on active bookings enforces single ownership of a slot. See [transaction contract](contracts/transactions.md) for both interleavings and the absent-closure-row case.

## Technical Context

- **Language/version**: strict TypeScript; package declares TypeScript `^6.0.3`, Node `>=22.12.0` (local Node 24.24.0).
- **Dependencies**: existing Next.js `^16.5.1`, React `^19.3.1`, next-intl, Tailwind, Drizzle, postgres-js and Supabase Auth. No new runtime package. Installed Next guides read before API planning: `node_modules/next/dist/docs/app/getting-started/{layouts-and-pages,mutating-data}.md`. Await route/search parameters; independently authorise every server action.
- **Storage**: existing PostgreSQL, additive professional fields, bookings and private continuation records. No receipt storage, ledger or cron introduced by 005. New tables follow existing RLS-enabled/no-policy convention; NO new RLS policies. Server code authorises every read/write.
- **Testing**: Vitest pure rules and real-Postgres repository/race tests via `SAKINAH_TEST_DATABASE_URL`; targeted Playwright `--project=chromium`. Do not introduce or use PGlite for new booking tests. Historical 004 plan references to PGlite are superseded by its actual repository tests and this plan.
- **Platform/type**: existing responsive Next.js web app, Vercel/Supabase; Arabic default and English.
- **Performance goals**: MVP discovery and one-professional reservation transactions; bounded date queries, no per-card queries, no external calls while holding locks. No invented latency SLA. Different professionals must proceed concurrently.
- **Constraints**: frozen references; integer piastres; UTC instants/IANA Cairo; shared pure rules; every stage has targeted tests, its own commit, then STOP for owner review.
- **Scope**: directory/profile/picker/form/handoff, auth continuation, additive schema and explicit 004 concurrency repair. No settings screens, payment UI, expiry scheduler or account-wide claim sweep.

## Constitution Check

All ten principles reviewed. The professional-gender wording conflict is resolved by the owner-approved Principle I amendment in constitution v1.0.1 (2026-12-27), matching brief section 12a. No exception is needed; implementation proofs are still required.

| Principle | Design and verification |
|---|---|
| I. Bilingual/RTL | All strings and refusal messages in `messages/ar.json` and `messages/en.json`, neutral and DRAFT; Western digits; locale preserved through auth. Gender never changes address/copy. Client gender is never collected; professional gender is an optional, voluntary public profile field under constitution v1.0.1 and brief section 12a. |
| II. Responsive | 360/768/1280 in both languages; summary above one-column form, compact seven-day strip; Chromium layout checks. |
| III. Money/time/ledger | Integer piastre snapshots, whole-EGP validation, immutable accepted terms, UTC instants and elapsed deadlines, IANA Cairo display. Holding creates no commission/ledger entry. |
| IV. Protected sessions | Parent lock on both sides closes B-02 including phantom inserts; unique active owner; guarded atomic lifecycle; closure/delete/block refusal for protected slots. Confirmed entitlement never depends on new-booking visibility. Billing events cannot release confirmed bookings. |
| V. Private/server authorised | Public allowlist projections; notes only for owning professional; verified session or specific guest capability for summary. No licence/contact/document leakage. No new RLS policy. |
| VI. One validation module | Field validators in existing validation package; one `notice.ts` for classification/deadlines and one `lifecycle.ts` for booking-slot decisions. Actions/repositories/components call rules, not copied conditions. Reuse visibility, badge, overlap and weekday rules. |
| VII. Design system | Reuse `src/components/ui` tokens/components including `WeekStrip`; compose Q6 layout from existing patterns. No frozen-folder changes/native pickers. Unsupported patterns block that UI stage pending design resolution. |
| VIII. Accessible | Labels, keyboard, visible focus, 44px targets, error association and announced race/terms-change results; Chromium keyboard/axe checks. |
| IX. Tested rules | Stage map includes deterministic two-connection races, direct constraint tests, rollback, replay, snapshots, privacy and both DST changes. |
| X. Source authority | Q1–Q9 and live brief/commission govern. No invented cancellation, suspension, privacy or billing policy. Frozen samples never become real data. |

## Project Structure

Artifacts: `plan.md`, `research.md`, `data-model.md`, `quickstart.md`, `contracts/{transactions,interfaces,lifecycle}.md`. No `tasks.md` produced.

Proposed implementation locations, not created here:

```text
src/lib/booking/{notice,lifecycle,eligibility,terms,access,repo,actions,continuation}.ts
src/lib/discovery/{repo,view}.ts
src/lib/availability/write-lock.ts
src/lib/availability/repo.ts                 # explicit slice 004 change
src/lib/validation/rules/                   # booking/settings validators
src/lib/db/schema.ts                        # additive fields/tables
src/lib/auth/                              # narrow continuation integration
src/app/[locale]/(public)/professionals/     # directory/profile/picker
src/app/[locale]/(public)/reserve/           # reservation/summary
src/app/[locale]/(client)/client/new-booking/ # shared journey replaces placeholder
src/components/{discovery,booking}/
messages/{ar,en}.json
drizzle/                                   # future additive migrations only
tests/unit/{booking,discovery,availability}/
tests/e2e/{discovery,booking,booking-auth,booking-dst}.spec.ts
```

One existing application. SQL orchestration lives in repositories; decisions live in shared rules. Constraint SQL and guarded compare-and-set persist rule decisions; they are not permission to duplicate rule conditions in callers.

## Proposed implementation stages

Each row ends with **only its targeted tests, a separate commit, and STOP for owner review**. These are review boundaries, not tasks. No stage starts in this plan step.

| Stage | Reviewable outcome | Tests owned by the stage |
|---|---|---|
| 1. Schema and shared rules | Additive schema/migrations for settings, bookings and continuation; notice/deadline/terms/lifecycle/validation; synthetic fixtures; test-only Postgres harness. | Pure validation, notice boundaries, settings completeness, lifecycle and stale-release rules; real Postgres constraints including direct duplicate-owner inserts, piastres, FKs, required consent, rollback; both DST unit fixtures. |
| 2. Repair slice 004 B-02 | Parent-lock helper; change existing `replaceWeeklyDaysOff` and `insertClosure` in `src/lib/availability/repo.ts`; transactional reservation repository. Explicit 004 change, not only a 005 caller. | Relevant 004 closure/weekday/action/repo tests; deterministic races in both orders for weekly update, whole-/part-day closure including absent row; booking/delete/block, same-slot contention, replay, rollback, different-professional progress, unrelated same-professional slot INSERT progress while the parent gate is held, adjacency. Targeted existing availability Chromium refusal cases. |
| 3. Discovery and selection | Public projections, directory filters/order, profile/badge and picker; existing visibility gate on reads. | AND filters, name/specialty search, locale sorting, absent content, privacy, all visibility results and stale slots; discovery Chromium both locales/widths. |
| 4. Reservation and auth continuation | Two acceptances, form/summary, changed-terms reacceptance, prefill, guest-first sign-up and verified attachment. | Access/replay/terms tests including settings race/repeated edits; auth redirect/confirmation/signup regressions; guest/client Chromium, abandoned/unconfirmed/wrong-account attachment, neutral signup responses. |
| 5. Cross-slice proof and finish | 006 contract proof, responsive/accessibility and controlled-clock coverage; explicit release prerequisites. | Both DST transitions/languages in Chromium; relevant booking/availability keyboard and axe at all widths; confirmed entitlement unaffected by visibility/billing-event inputs. Full `npm run check` once at slice end, plus targeted slice Chromium files. |

Actual `package.json` `check` runs token/translation/logical/lint/type/unit checks, **not e2e**, despite CLAUDE's description. Run targeted Chromium separately. No Firefox/WebKit. An earlier full check is allowed only if targeted tests reveal a possible earlier regression. Full check requires safe test DB configuration because existing repository tests also access Postgres.

## Owner questions, conflicts and release gates

- Supply/approve separate data-processing consent wording, retention periods and deletion rules, and review bilingual DRAFT copy. No retention/deletion job or legal promise is invented. Professional/legal review remains required before release.
- Schedule real professional settings/profile screens before production booking; future writes must use the revision and lock protocol. 005 owns the missing columns, not those screens or real values.
- Decide suspension behaviour at its source before enabling it. Do not add `suspendedAt` conditions beside the current visibility gate. Future billing integration must extend shared eligibility and preserve confirmed access; billing is outside 005.
- With 006, settle booking-created email wording/triggers and deliver client/professional notifications, guest reference delivery, expiry and review processing before combined release.
- In 006/billing, reconcile internal force-confirm with commission accruing only on professional confirmation. Other commission-source inconsistencies (day 8 versus decided day 3, blanket reversal versus late cancellation) need reconciliation when billing is planned; no hold accrual here.
- Resolved: the owner-approved constitution v1.0.1 amendment (2026-12-27) aligns Principle I with brief section 12a and FR-002: optional, voluntary public professional gender; no client gender collection; neutral interface copy for everyone. Stages 1/3 have no remaining gender governance gate.
- Privately configure `SAKINAH_TEST_DATABASE_URL` for a local database exactly `sakinah_test` before tests. Existing 004 comments describe a throwaway schema in the real project; that is not permission here. Refuse unverified/non-test targets. Applying any migration to the real project requires a fresh explicit yes at that later moment.

**Gate disposition:** technical design is settled; no technical `NEEDS CLARIFICATION` remains. The Principle I conflict is resolved by constitution v1.0.1. Production remains blocked by the listed prerequisites. No tasks or implementation step is authorised by this plan.

## Complexity Tracking

No exception claimed. Parent lock and active-owner index protect different invariants. An occupancy-table redesign or advisory-key system is rejected as extra complexity; see research R1–R2.

## Connected-test safety prerequisite

Use only owner-approved `SAKINAH_TEST_DATABASE_URL` for an explicitly approved local endpoint and database exactly `sakinah_test`; no fallback to or reassignment of `DATABASE_DIRECT_URL`. Complete T001?T005 approvals, then the full T009 audit and T010 offline rejection tests before ANY connected test, application-server startup or teardown. Verify local server/database identity and owner-enabled `btree_gist` before writes. SQL isolation alone does not isolate auth, storage or email. Both Playwright servers, all helpers and run-owned cleanup must pass the same provider gate. No rejected target is probed. The tasks document owns this gate; no connection is authorised by this document.
