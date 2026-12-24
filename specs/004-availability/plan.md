# Implementation Plan: Professional Availability

**Branch**: `004-availability` | **Date**: 2026-12-22 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/004-availability/spec.md`

## Summary

An approved professional manages their own bookable time: adding and removing one-off slots on a week grid, a
recurring weekly day off (default Friday/Saturday), and one-off day-off/block closures with a private reason. Every
slot and closure is stored as a UTC instant and shown in `Africa/Cairo` by zone name. A slot in state `held` or
`confirmed` is protected from deletion, blocking or closure (Constitution IV); this slice never creates those states
itself — it only creates, deletes, blocks and unblocks `open` slots, leaving the hold/confirm transitions to the
booking slice. Client-facing visibility of a professional's availability is decided by one server-side function
(FR-020), so a future suspension rule can be added without touching slot or closure data. The "share availability"
image export is out of scope (spec Open Question 2, owner to confirm).

The stack is the one already decided (Next.js App Router, TypeScript, Tailwind with logical properties, next-intl,
Supabase Postgres with Drizzle, Supabase Auth, `pg_cron`/`pg_net`/Vault already configured for other slices, Vitest,
Playwright). **No new npm package, no new cron job, no new Vault secret.** Key choices, each explained in
[research.md](research.md):

1. **No-overlap is a database constraint, not application code alone** (Constitution, Technology Constraints):
   an `EXCLUDE` constraint on `availability_slots` using `btree_gist`, covering every slot state (R-01).
2. **A closure never changes a slot's row.** `FR-012`'s "hide without altering the underlying slot records" is read
   literally: visibility to anything that lists available slots is computed at read time by checking for an
   overlapping weekly day off or closure, never by writing to the slot (R-02).
3. **The FR-020 visibility check is one pure function**, `canShowAvailabilityToClients`, that today reads only the
   account role and is written so a later suspension input is one new parameter there, not a new call site (R-03).
4. **Cairo wall-clock ↔ UTC conversion is one new function added to the existing `src/lib/time.ts`**, reusing its
   `Intl`-based, zone-name approach rather than a date library (R-04).
5. **The 06:00–22:00 window and the 15-minute step are application-level checks, not database checks**, because they
   are Cairo local-clock rules and a `CHECK` constraint cannot resolve a time zone; the no-overlap and duration-range
   rules that *are* timezone-independent stay in the database (R-05).

## Technical Context

**Language/Version**: TypeScript (strict), as slices 001–003. Node.js v24 LTS. Commands in this plan are PowerShell.

**Primary Dependencies**: Existing only — Next.js, React, next-intl, Tailwind, `@supabase/supabase-js`,
`@supabase/ssr`, `drizzle-orm`, `postgres`. Dev: Vitest, Playwright, `@electric-sql/pglite`, `@axe-core/playwright`.
**Added: none.** **New platform piece, not a package**: the Postgres `btree_gist` extension, needed for the
no-overlap `EXCLUDE` constraint (R-01). This is an owner step (enabling an extension in the Supabase dashboard or a
migration-run `CREATE EXTENSION`), recorded once implementation starts; it is not a Vault secret and not a new cron
job.

**Storage**: PostgreSQL on Supabase through Drizzle. New tables: `availability_slots`, `weekly_days_off`,
`availability_closures` ([data-model.md](data-model.md)). No Supabase Storage use (no files in this slice).

**Testing**: Vitest for rules and repositories (pure modules, plus PGlite for the SQL rules, as slices 002/003).
Playwright **Chromium only** (`--project=chromium`) for this slice's flows (CLAUDE.md). Firefox/WebKit are not run in
this slice.

**Target Platform**: As slices 001–003: current browsers, Vercel hosting.

**Project Type**: Web application, the one existing Next.js project at the repository root.

**Performance Goals**: SC-001 (slot add under 10s of interaction, no reload). Week-view and closures queries are one
indexed query each per professional per request.

**Constraints**: Every user-facing string from the translation files, gender-neutral (Constitution I; see spec's
Copy Requiring Owner Review table, already fixed for §10 in this slice's own spec-copy commit). Money: none (no
pricing in this slice; the integer-piastres rule is noted but not exercised). Times UTC, shown in `Africa/Cairo` by
zone name, never a fixed offset (Constitution III). Authorisation in server code only, never Supabase row rules
(Constitution V, Technology Constraints). No horizontal scroll at 360/768/1280 in both directions (Constitution II).

**Scale/Scope**: MVP volume (one professional's own calendar at a time). 2 screens (`/pro/hours`,
`/pro/hours/closures`), 3 tables, 6 server actions, 1 internal visibility check (FR-020, no screen of its own — it is
called by a later slice).

## Constitution Check

*GATE: passes before research; re-checked after design below.*

| Principle | How this plan satisfies it |
|-----------|----------------------------|
| I. Bilingual and RTL-first | Every string in `messages/ar.json`/`messages/en.json`, new namespaces `availability`, `closures` (the Copy Requiring Owner Review table in spec.md, already rewritten gender-neutral in this slice's own spec-copy commit). No hard-coded text. |
| II. Responsive | `/pro/hours` and `/pro/hours/closures` get 360/768/1280 layouts in both directions before being built. Confirmed gap (analysis-report.md F5): the frozen week grid (`admin-availability.dc.html`) has no narrow-width variant — tracked as G50 in this slice's own `design-system-gaps.md`, for owner approval before `WeekGrid.tsx` is built (tasks.md T029a). The calendar heat widget (FR-018/`MiniCalendarHeat`) needs no new gap — its 7-cell, 36px grid already fits 360px under the existing documented "heat month" pattern. Chromium checks at the three widths. |
| III. Money, time, ledger | No money in this slice. Every slot/closure timestamp is `timestamptz` (UTC), converted for display through `src/lib/time.ts` by the `Africa/Cairo` zone name (R-04), never a stored offset. |
| IV. Confirmed sessions protected (NON-NEGOTIABLE) | FR-007, FR-009, FR-011, FR-013: deleting/blocking a `held`/`confirmed` slot, adding a weekly day off over a future protected occurrence, or creating a closure over a protected slot are all refused in the same server action that would otherwise perform the change, before any write (data-model.md "Protection checks"). No path writes to a protected slot. |
| V. Private, server-authorised | Every action requires `requireProfessionalArea` (existing, FR-015) plus an ownership check (`slot.professionalId === account.id`) in server code (contracts/server-actions.md). A closure's `reason` is never selected by any client- or admin-facing query (FR-016) — the repository functions used outside the owning professional's own pages simply do not select that column. Row security stays on with no policies, as in slices 002/003 (Technology Constraints: authorisation lives in server code, not Supabase row rules). |
| VI. One validation module | New rules (duration range, 15-minute step, 06:00–22:00 window, weekday set, closure range) are added to `src/lib/validation/rules/`, each with both-language messages, reused by the server actions and (where relevant) client-side pre-checks. No action defines its own ad hoc rule. |
| VII. Design-system only | Screens follow `design/screens/admin-availability.dc.html` and `admin-availability-slot-web.dc.html` for layout and copy meaning only (frozen reference, not copied markup, CLAUDE.md). One documented conflict: those design files use feminine-addressed Arabic wording (design-system "Writing" panel), which this slice's copy table already replaces with the neutral rewrite brief.md §10 requires — see "Screens" below. |
| VIII. Accessible | Labelled time/duration inputs, 44px touch targets on week-grid cells, visible focus, `aria-live` on add/delete/block results, axe checks in the e2e specs. |
| IX. Business rules tested | Every FR has a Vitest test reachable without the UI (test map in [quickstart.md](quickstart.md) and the spec's own Test Plan); e2e covers only the flows, Chromium only this stage. |
| X. Rules change at the source | No rule in this plan contradicts or extends `brief.md`/`commission.md`; the one genuine gap (exact closure-overlap and add-slot-refused wording) is already marked **Draft — pending owner review** in spec.md's copy table, not decided here. |

**Gate result**: pass. No violation needs the Complexity Tracking table below to justify it; it is included empty per
the template's own rule ("fill only if violations").

**Re-check after design (data model, contracts, research)**: still passes — the design added no colour outside
tokens, no copy outside translation files, no authorisation outside server code, no new package, no change to the
002/003 Vault secrets or cron jobs (R-06).

## Project Structure

### Documentation (this feature)

```text
specs/004-availability/
├── plan.md                         # This file
├── research.md                     # Decisions R-01 to R-06
├── data-model.md                   # Tables, constraints, indexes, protection checks
├── quickstart.md                   # How to prove the slice works (PowerShell), test map
├── design-system-gaps.md           # G50, for the owner to decide (confirmed in the post-tasks fix pass, analysis-report.md F5)
├── contracts/
│   ├── server-actions.md           # Each action: inputs, who may call it, where the check runs, errors
│   └── visibility-check.md         # FR-020: the one function, its contract, how suspension plugs in later
└── tasks.md                        # Not produced by this command (/speckit-tasks)
```

### Source Code (repository root)

```text
src/
├── app/[locale]/(professional)/pro/
│   └── hours/
│       ├── page.tsx                           # AMENDED: replaces the slice-001 placeholder; week grid, add-slot form, calendar
│       └── closures/
│           └── page.tsx                       # NEW: weekly day off + one-off days off/blocks ("Days off and blocks")
├── lib/
│   ├── availability/                          # NEW
│   │   ├── slots.ts                           # pure: window/step/duration checks, overlap shape (DB enforces the fact)
│   │   ├── closures.ts                        # pure: whole-day/range shape checks, protected-slot overlap detection
│   │   ├── weekly-days-off.ts                 # pure: weekday set validation, future-occurrence protection check
│   │   ├── visibility.ts                      # FR-020: canShowAvailabilityToClients(role) — contracts/visibility-check.md
│   │   ├── repo.ts                            # queries + transactions against availability_slots/weekly_days_off/availability_closures
│   │   ├── actions.ts                         # server actions (contracts/server-actions.md)
│   │   └── deps.ts                            # wires the real repo
│   ├── time.ts                                 # AMENDED: + cairoWallClockToUtc(day, hour, minute) (R-04)
│   ├── validation/rules/                       # AMENDED: slot-window.ts, slot-duration.ts, closure-range.ts, weekday-set.ts
│   └── db/schema.ts                            # AMENDED: 3 tables, 1 enum (slot_state)
├── components/availability/                    # WeekGrid, AddSlotForm, SlotDetailPanel, ClosuresList, WeeklyDayOffControl,
│                                                #   AddClosureForm, MiniCalendarHeat (FR-018)
drizzle/
├── 0008_availability_tables.sql                 # generated
└── 0009_availability_constraints_rls.sql        # hand-written: btree_gist, EXCLUDE constraint, CHECKs, indexes, row security on (no policies)
messages/{ar,en}.json                            # availability.*, closures.* namespaces (already drafted, Draft status, in spec.md)
tests/
├── unit/availability/…                          # rules, repo (PGlite), visibility.test.ts, time-cairo.test.ts
└── e2e/availability.spec.ts                      # Chromium only
```

**Structure Decision**: One Next.js project, as slices 001–003. Every decision that a unit test must reach without a
database or UI lives in a pure module under `src/lib/availability/` (`slots.ts`, `closures.ts`,
`weekly-days-off.ts`, `visibility.ts`), mirroring slice 003's `status.ts`/`badge.ts` pattern (Constitution IX).
Database work sits only in `repo.ts`, exercised against PGlite. `page.tsx` under `/pro/hours` replaces the slice-001
placeholder; it and its `closures` child both call `requireProfessionalArea` themselves (FR-015), never relying on
the layout alone.

## Stages

CLAUDE.md: stop after each implementation stage for the owner's review, and commit after each stage. `tasks.md`
(a later command) will break each stage into tasks.

| Stage | Contents | Needs owner first |
|-------|----------|--------------------|
| **1. Data and rules** | Migrations 0008/0009, schema, pure modules (`slots.ts`, `closures.ts`, `weekly-days-off.ts`, `visibility.ts`), new validation rules and translations, PGlite repository tests. No screens. | Approve enabling `btree_gist` (owner step, not a code change) |
| **2. Slot management (US1)** | `/pro/hours` week grid, add-slot form, delete/block/unblock, the refusal messages (FR-002–FR-007). | — |
| **3. Weekly day off and closures (US2)** | `/pro/hours/closures`, weekly day off control, one-off day off/block form, protection checks (FR-008–FR-013, FR-016). | — |
| **4. Timezone proof (US3)** | `cairoWallClockToUtc`, round-trip tests across a summer-offset and a non-summer Cairo date (unit-level, with fixed past dates so the result does not depend on when the test runs; Egypt has observed daylight saving every year since 2023, so this is real, recurring behaviour, see quickstart.md "Why the proof uses fixed past dates"). | — |
| **5. Visibility check (US4)** | `canShowAvailabilityToClients`, wired into the (currently empty) client-facing query point so a later slice has one place to call (FR-020). Re-confirms FR-015's existing applicant/rejected guard is unchanged. | — |
| **6. Finish** | Mini-calendar heat widget (FR-018), responsive and accessibility checks at the three widths, full Chromium e2e flows. | — |

## Constitution Check (post-design)

Unchanged from the pre-design gate above: pass.

## Complexity Tracking

*No Constitution violation in this plan; nothing to justify.*
