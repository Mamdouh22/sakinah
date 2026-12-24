# Quickstart: Professional Availability

PowerShell commands, as the project's other slices. Tests are **not** run in this plan stage (CLAUDE.md); this is the
guide for the implementation stages to follow.

## Prerequisites

- `btree_gist` extension available (owner step: enable it in the Supabase project, or let migration
  `0009_availability_constraints_rls.sql`'s own `CREATE EXTENSION IF NOT EXISTS btree_gist` run — whichever the
  Supabase plan permits).
- An approved `professional` test account (existing e2e helper, `tests/e2e/support/accounts.ts`).

## Per-stage test plan (targeted, not the full `npm run check`)

| Stage | Unit | Chromium e2e |
|---|---|---|
| 1. Data and rules | `tests/unit/availability/slots.test.ts`, `closures.test.ts`, `weekly-days-off.test.ts`, `repo.test.ts` (a real Postgres test schema, not PGlite — see "Open Technical Question: repo-test database" in tasks.md — overlap `EXCLUDE`, `CHECK`s) | — |
| 2. Slot management | `slots.test.ts` (window/step/duration/midnight cases), `actions.test.ts` (ownership, protected-state refusal) | `availability.spec.ts`: add, see it appear without reload; delete; block/unblock |
| 3. Weekly day off and closures | `weekly-days-off.test.ts` (FR-009 protection), `closures.test.ts` (FR-011 protection, hide/restore) | `availability.spec.ts`: set a weekly day off and see add-slot refused on that weekday with a link; add a closure, see slots disappear/reappear; attempt a closure over a protected slot and see the refusal with a bookings link |
| 4. Timezone proof | `time-cairo.test.ts`: `cairoWallClockToUtc`/`formatTime` round-trip for a Cairo summer-offset date and a non-summer date, using fixed past dates so the test never changes with the calendar (see "Why the proof uses fixed past dates" below) | — |
| 5. Visibility check | `visibility.test.ts` (contracts/visibility-check.md) | — |
| 6. Finish | — | `availability.spec.ts`: applicant/rejected redirected from `/pro/hours*`; axe checks; 360/768/1280 in both directions |

Run only the file(s) a stage touches, e.g.:

```powershell
npx vitest run tests/unit/availability/slots.test.ts
npx playwright test tests/e2e/availability.spec.ts --project=chromium
```

Full `npm run check` runs once, at the end of the whole slice (CLAUDE.md), unless a targeted test surfaces something
that looks like a regression in an earlier slice.

## Why the proof uses fixed past dates (and why it is not a one-off edge case)

Egypt reinstated daylight saving time by law in 2023 and has observed it every year since, including 2026: UTC+3 from
the last Friday of April to the last Thursday of October, UTC+2 for the rest of the year. It is not fixed at UTC+2
(owner-confirmed 2026-12-24; an earlier version of this section said otherwise, which was wrong). The next change is
around April 2027.

This means the app will meet a real UTC+2/UTC+3 change every year, in live data and not only in test fixtures. Slots
and closures added for a summer date are real +3 values, and a week that contains a change day (an April week with a
23-hour day, an October week with a 25-hour day) is ordinary use, not a rare case. T048 therefore validates real,
recurring behaviour.

SC-004's "one summer date, one non-summer date" requirement is still tested as a **unit-level** proof of
`cairoWallClockToUtc`/`formatTime`, with fixed past dates (2023-05-01 vs. 2023-11-01, 2014-06-15 vs. 2014-12-15, plus
the real 2023 change days of 28 April and 26 October). The dates are fixed on purpose: a test that used "next summer"
would give different answers depending on the day it runs, and FR-004 refuses slots in the past, so the time-conversion
module is tested directly and not through the slot-creation workflow. Future summer dates are reachable through
`addSlot` too, so a summer slot added through the app is a real +3 case in everyday use.

## Open Technical Questions

Each has a recommended default and a one-line reason. None decides an owner question (spec Open Questions 1–3 stay
**Owner decision required**, unchanged).

1. **Hard-delete vs. soft-delete for `availability_closures`.** **Recommended: hard-delete** (research R-02). Reason:
   nothing in `brief.md` requires closure history, unlike the billing ledger (Constitution III), so a `removed_at`
   column would protect nothing anyone reads.
2. **Does the no-overlap constraint cover `blocked` slots too?** **Recommended: yes, every state** (research R-01).
   Reason: FR-004 says "overlaps any existing slot," and a blocked slot still represents reserved time.
3. **Granularity of the FR-009 weekly-day-off refusal.** **Recommended: refuse the whole `setWeeklyDaysOff` call**
   when any newly-added weekday has a future protected occurrence, naming the conflicting date(s), rather than
   silently applying the change to the other weekdays. Reason: a partial-apply policy is not in the spec, and
   brief.md §8 requires every refusal to name what to fix — a partial silent success would hide that from the
   professional.
4. **Data source for the FR-018 calendar heat indicator.** **Recommended:** one indexed query per visible month,
   grouping `availability_slots` by `cairo_date` (derived via `starts_at AT TIME ZONE 'Africa/Cairo'`), joined against
   `weekly_days_off`/`availability_closures` for the day-off marker — not one query per day. Reason: FR-018 is a
   convenience feature (spec); an N-query-per-day approach would not scale with the month view and has no
   correctness reason to exist.
5. **Spec Open Questions 1–3** (suspension rule, share-availability scope, exact closure/refusal wording) remain
   **Owner decision required**, carried forward unchanged — this plan does not decide them (see contracts/visibility-check.md for how Open Question 1 plugs in once decided).
