# Specification Analysis Report: 004-availability

Scope: spec.md, plan.md, data-model.md, research.md, quickstart.md, contracts/server-actions.md,
contracts/visibility-check.md, tasks.md — cross-checked against the live constitution and the actual code in
`src/`, `drizzle/`, `tests/unit/db/harness.ts` for slices 001–003. Read-only: nothing below was fixed.

## Findings

| ID | Category | Severity | Location(s) | Summary | Recommendation |
|----|----------|----------|-------------|---------|----------------|
| F1 | Constitution Alignment | **CRITICAL** | plan.md:122,130 ("Project Structure"); tasks.md T005, T015, T016 | Constitution VI ("All validation rules live in one shared module... No screen, form or endpoint defines its own rule") is established in the actual codebase by slice 003: the condition itself (e.g. the 0–60 range in `years.ts`) lives **only** in `src/lib/validation/rules/*.ts`, and callers (`apply.ts`, `reapply.ts`) call `validate("years", …)` rather than re-checking the bound themselves. Slice 004's plan instead puts the same window/step/duration/midnight conditions in **two** places: `src/lib/availability/slots.ts` (T005: "duration-range check, 06:00–22:00 Cairo-local window + 15-minute boundary, past-date check, midnight-crossing check") and separately `src/lib/validation/rules/slot-window.ts`/`slot-duration.ts` (T015/T016: "with Arabic and English messages"). Neither plan.md nor tasks.md says one calls the other; as written, two independent implementations of the same numeric/time rule can drift apart, which is exactly what Constitution VI forbids. | Before Stage 1: make `slots.ts`'s checks call into `validation/rules/slot-window.ts`/`slot-duration.ts` for the actual condition (as `apply.ts` calls `years.ts`), with `slots.ts` only sequencing/composing the calls and shaping the result for the server action. Update T005/T015/T016 to say this explicitly, and remove the implication that `slots.ts` re-derives the bounds itself. |
| F2 | Inconsistency | HIGH | quickstart.md:17 ("repo.test.ts (PGlite: overlap EXCLUDE, CHECKs)"); tasks.md T020, T043, T055 ("against a real Postgres instance... not PGlite"); data-model.md does not mention the test backend at all | quickstart.md's Stage 1 test-plan row explicitly says the EXCLUDE-constraint/CHECK tests run against **PGlite**. tasks.md (written after quickstart.md, per the Input list) explicitly reverses this for the same tests (T020/T043/T055), adding a new "Open Technical Question: repo-test database (not PGlite)" section with its own recommended default (a dedicated Supabase test schema). The two documents give contradictory instructions for the same test file (`tests/unit/availability/repo.test.ts`); whoever implements Stage 1 from quickstart.md alone would reach for the existing `tests/unit/db/harness.ts` (PGlite) and may discover only at run time that `btree_gist`/`EXCLUDE` isn't exercised there the way CHECKs are. | Before Stage 1: resolve which is correct (tasks.md's "real Postgres instance" reasoning looks like the one actually acted on, since it's the more recent, more detailed artifact) and edit quickstart.md's Stage 1 row to match, so the two don't disagree. If PGlite in fact does support `btree_gist`/`EXCLUDE` constraints, say so and revert tasks.md instead — don't leave both readings live. |
| F3 | Coverage Gap | HIGH | spec.md FR-017, Edge Cases ("Adding a slot that would exactly abut... allowed"), Test Plan ("adjacent slots with zero gap are accepted"); tasks.md T027 | FR-017 (no minimum buffer required) and the matching edge case/test-plan line are never cited by any task. T027's "one refusal test per `addSlot` check... and one success case" does not call out the back-to-back/zero-gap acceptance case by name anywhere in tasks.md, so this specific, spec-mandated positive assertion (adjacent slots with no gap must be *accepted*, not merely "a success case" in general) has no task that is visibly responsible for it. | Add an explicit sub-bullet to T027 (or a new task) naming the zero-gap-adjacent-slots acceptance case, citing FR-017 and the Edge Cases line, so it isn't silently satisfied (or silently missed) by a generic "success case." |
| F4 | Coverage Gap | MEDIUM | spec.md FR-001, FR-004, FR-006, FR-008, FR-010, FR-013 | These six FRs are functionally implemented by tasks (FR-001/FR-004 by T026; FR-006 by T028/T029; FR-008 by T038; FR-010 by T040; FR-013 by the protection checks throughout T028/T038/T040), but — unlike every other FR in tasks.md — none of these six is ever cited by its FR number in any task description. This is lower severity than F3 because the implementing tasks clearly exist; it's a citation/traceability gap, not a missing-implementation gap. | When editing tasks.md for F1–F3, also add the missing FR-### citations to T026, T028, T029, T038, T040 so every FR in spec.md is traceable to a task by number, not just by description match. |
| F5 | Inconsistency (minor) | LOW | plan.md:78 (Constitution Check table, Principle II row: "tracked in a `design-system-gaps.md` for this slice if the design system is missing a mobile variant") | No task in tasks.md creates or references a `design-system-gaps.md` file, so this plan.md commitment has no corresponding task if the gap turns out to exist. Low severity because it's conditional ("if... is missing") and may resolve to nothing. | If Stage 2/3 implementation discovers a missing mobile variant, add the `design-system-gaps.md` note at that point; no action needed now unless the owner wants it pre-scheduled as a task. |

No findings for checks 4 (owner-decision leakage) or 7 (conflicts with slices 001–003's actual code) beyond what's
already correctly handled:

- **Owner-decision leakage (check 4)**: verified clean. `requireProfessionalArea` (`src/lib/auth/guards.ts`) is
  exactly `requireRole(["professional"], path)` with no `suspendedAt` check today, and no code anywhere writes
  `professional_accounts.suspended_at` yet — so the spec's claim ("no admin action exists yet to produce a suspended
  professional") is true of the actual code, not just the handoff notes. `canShowAvailabilityToClients` (contracts/
  visibility-check.md) takes only `role` and is explicit that the suspension branch is not pre-built. Tasks.md's
  Blocked section (BLOCKED-1, BLOCKED-2) and "Owner Confirmation Needed" section correctly list all three owner
  decisions (suspension, share-availability scope, admin/professional-workspace naming) and no task in Phases 1–6
  silently assumes any of them.
- **Conflicts with 001–003 (check 7)**: verified clean. `professional_accounts.suspended_at` already exists in
  `src/lib/db/schema.ts:186` exactly as contracts/visibility-check.md assumes ("already present... unused by
  availability until now"). `src/lib/time.ts` has no existing wall-clock→UTC function, so `cairoWallClockToUtc`
  (R-04) is genuinely new, not a redefinition of an existing one. Migration numbering (0008/0009) is free — the
  repo's highest existing migration is `0007_onboarding_cron.sql`. `0002_cron_jobs.sql` and `0007_onboarding_cron.sql`
  are correctly left untouched by the plan. `requireRole`'s role matrix (`ROLES` in `src/lib/auth/roles.ts`) matches
  the five statuses FR-015/FR-020 rely on. The `/pro/hours` placeholder page T033 "replaces" does exist today at
  `src/app/[locale]/(professional)/pro/hours/page.tsx` and is a `PlaceholderPage`, consistent with plan.md's claim.

## Coverage Summary Table

| Requirement Key | Has Task? | Task IDs | Notes |
|---|---|---|---|
| FR-001 | Yes (uncited) | T026 | See F4 |
| FR-002 | Yes | T005, T006, T015, T026, T027 | — |
| FR-003 | Yes | T005, T006, T015, T026, T027 | — |
| FR-004 | Yes (uncited) | T003, T020, T026 | See F4 |
| FR-005 | Yes | T005, T006, T023, T026, T027 | — |
| FR-006 | Yes (uncited) | T028, T029 | See F4 |
| FR-007 | Yes | T028, T029, T032 | — |
| FR-008 | Yes (uncited) | T038 | See F4 |
| FR-009 | Yes | T009, T010, T038, T039 | — |
| FR-010 | Yes (uncited) | T040 | See F4 |
| FR-011 | Yes | T007, T008, T040, T041 | — |
| FR-012 | Yes | T042, T043 | — |
| FR-013 | Yes (uncited) | T028, T038, T040 | See F4 |
| FR-014 | Yes | T013, T026 | — |
| FR-015 | Yes | T033, T046, T056 | — |
| FR-016 | Yes | T045 | — |
| FR-017 | Partial | T020 (general), **not explicitly cited for the success case** | See F3 |
| FR-018 | Yes | T024, T053, T054 | — |
| FR-019 | Structural only | — | Satisfied by the `slot_state` enum/schema shape (data-model.md); no behavioural task needed |
| FR-020 | Yes | T011, T012, T049–T052 | — |

## Constitution Alignment Issues

- **F1** (CRITICAL) — Principle VI risk, detailed above.

## Metrics

- Total Functional Requirements: 20
- Total Success Criteria (buildable): 6 (all covered)
- Total Tasks: 58
- FR Coverage: 20/20 (100%) have an implementing task; 6/20 lack an explicit FR-number citation (F4)
- Ambiguity Count: 0 new (spec.md's own Open Questions already track the 3 genuine ambiguities)
- Duplication Count: 1 (F1 — rule-logic duplication risk)
- Critical Issues Count: 1 (F1)

## Next Actions

- **F1 is CRITICAL** (constitution risk) and **F2 is HIGH** (contradictory test-infrastructure instructions for the
  same task) — both should be resolved by editing plan.md/tasks.md/quickstart.md **before** Stage 1 starts, since
  Stage 1 is exactly where `slots.ts`, `validation/rules/slot-window.ts`, and `repo.test.ts` are built.
- F3 (HIGH, coverage gap) should be folded into the same tasks.md edit — add the zero-gap case explicitly to T027.
- F4 (MEDIUM) and F5 (LOW) can be fixed in the same pass or deferred; they don't block starting Stage 1 either way.
- **Verdict: tasks.md is not safe to implement as-is for Stage 1.** It needs one more edit pass — resolving F1 (rule
  duplication) and F2 (PGlite vs. real Postgres contradiction) specifically — before Stage 1's tasks (T001–T020) are
  started. Stages 2–6 are not blocked by anything found here beyond carrying the same F1 fix through (since
  `slots.ts`/`closures.ts`/`weekly-days-off.ts` are reused by every later stage).
- Suggested commands: manually edit `specs/004-availability/tasks.md` (T005, T015, T016, T020, T027, T043, T055) and
  `specs/004-availability/quickstart.md` (Stage 1 row) per the recommendations above; re-run `/speckit.analyze` after,
  to confirm the contradiction and gaps are closed.

Would you like concrete remediation edits drafted for F1–F4 (as diffs to tasks.md/quickstart.md), for your review
before anything is applied?
