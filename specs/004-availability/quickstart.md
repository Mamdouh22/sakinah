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
| 4. Timezone proof | `time-cairo.test.ts`: `cairoWallClockToUtc`/`formatTime` round-trip for a historical Cairo summer-offset date and a historical non-summer date (see "Why historical dates" below) | — |
| 5. Visibility check | `visibility.test.ts` (contracts/visibility-check.md) | — |
| 6. Finish | — | `availability.spec.ts`: applicant/rejected redirected from `/pro/hours*`; axe checks; 360/768/1280 in both directions |

Run only the file(s) a stage touches, e.g.:

```powershell
npx vitest run tests/unit/availability/slots.test.ts
npx playwright test tests/e2e/availability.spec.ts --project=chromium
```

Full `npm run check` runs once, at the end of the whole slice (CLAUDE.md), unless a targeted test surfaces something
that looks like a regression in an earlier slice.

## Why historical dates prove the timezone rule, not future ones

Egypt has not observed a summer offset since 2023 and is currently fixed at UTC+2 (spec Assumptions). FR-004 also
refuses any slot in the past. These two facts together mean the **business action** `addSlot` can never be used,
today, to create a slot on a date when Egypt observed +3 — there is no such future date yet. SC-004's "one summer
date, one non-summer date" requirement is therefore a **unit-level** proof of `cairoWallClockToUtc`/`formatTime`
directly (e.g. 2014-06-15 vs. 2014-12-15, or 2023-05-01 vs. 2023-11-01 — the brief, re-instated, then cancelled
window), bypassing `addSlot`'s own past-date refusal entirely, because it is testing the time-conversion module in
isolation, not the slot-creation workflow. If Egypt's policy changes again in the future, the same test gains a
third, now-reachable, live case for free — nothing about the test needs to change.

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
