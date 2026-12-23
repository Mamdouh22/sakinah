# Data Model: Professional Availability

All three tables are new. None is append-only — unlike the billing ledger (Constitution III), nothing here is a
financial record, and the spec places no history requirement on a closure or a weekly-day-off change: rows are
updated or deleted in place. Row security is enabled with no policies, as in slices 002/003 (authorisation is server
code only, Constitution V, Technology Constraints).

## `availability_slots`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK, default random | |
| `professional_id` | `uuid` NOT NULL, FK → `profiles(id)` ON DELETE CASCADE | |
| `starts_at` | `timestamptz` NOT NULL | UTC instant (Constitution III). |
| `duration_minutes` | `smallint` NOT NULL | |
| `state` | `slot_state` enum NOT NULL DEFAULT `'open'` | `open` \| `held` \| `confirmed` \| `blocked`. This slice only ever writes `open`/`blocked`; `held`/`confirmed` are written by the booking slice (FR-019). |
| `created_at` | `timestamptz` NOT NULL DEFAULT now() | |
| `updated_at` | `timestamptz` NOT NULL DEFAULT now() | |

**Constraints**
- `CHECK (duration_minutes BETWEEN 30 AND 120)` — FR-002.
- `EXCLUDE USING gist (professional_id WITH =, tsrange((starts_at AT TIME ZONE 'UTC'), (starts_at AT TIME ZONE 'UTC') + make_interval(mins => duration_minutes::int), '[)') WITH &&)` — FR-004, every state (research R-01). Needs `CREATE EXTENSION IF NOT EXISTS btree_gist`. The range is built on the UTC wall-clock value, not on the `timestamptz` column directly: `timestamptz` arithmetic depends on the session time zone, so Postgres refuses it in an index expression (found when writing `0009`; the first draft of this line used `tsrange(starts_at, starts_at + (duration_minutes || ' minutes')::interval, '[)')`, which does not compile).
- 06:00–22:00 window, 15-minute step, past-date, and midnight-crossing (FR-003, FR-005) are **not** database
  constraints (research R-05) — enforced in `src/lib/availability/slots.ts` before a write is attempted, and unit
  tested directly.

**Indexes**
- `availability_slots_professional_starts_at_idx` on `(professional_id, starts_at)` — week-view and overlap-adjacent lookups.
- `availability_slots_professional_state_idx` on `(professional_id, state)` — "does this professional have any future `held`/`confirmed` slot" checks (FR-009, FR-011).

## `weekly_days_off`

One row per professional, **created lazily**: nothing creates it when a professional is approved. Until the professional's first save, there is no row and the code reads the default, Friday and Saturday (FR-008), through `readWeeklyDaysOff` in `src/lib/availability/repo.ts`; the first save (`replaceWeeklyDaysOff`) inserts the row. This is the intended design (owner decision, 2026-12-23), not a gap: it needs no change to slice 003's approval code and covers professionals approved before this slice existed. The column default `'{5,6}'` applies if a row is ever inserted without `weekdays`.

| Column | Type | Notes |
|---|---|---|
| `professional_id` | `uuid` PK, FK → `profiles(id)` ON DELETE CASCADE | |
| `weekdays` | `smallint[]` NOT NULL DEFAULT `'{5,6}'` | 0 = Sunday … 6 = Saturday, matching `CairoDay.weekday` in `src/lib/time.ts`. Friday = 5, Saturday = 6. |
| `updated_at` | `timestamptz` NOT NULL DEFAULT now() | |

**Constraints**
- `CHECK (weekdays <@ ARRAY[0,1,2,3,4,5,6]::smallint[])` — every value in range.
- `CHECK (weekdays_are_sorted_distinct(weekdays))` — no duplicate weekday, stored sorted. A `CHECK` cannot contain a subquery, so the order-and-duplicate test is a small `IMMUTABLE` SQL function (`SELECT days = ARRAY(SELECT DISTINCT d FROM unnest(days) AS d ORDER BY d)`), created in `0009`.

**No index beyond the primary key** — always read by `professional_id` alone.

## `availability_closures`

One-off day off or block (FR-010). Hard-deleted when removed — no soft-delete column (research R-02; nothing reads a
removed closure, so there is nothing a `removed_at` column would protect that the row's absence does not already
guarantee).

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK, default random | |
| `professional_id` | `uuid` NOT NULL, FK → `profiles(id)` ON DELETE CASCADE | |
| `cairo_date` | `date` NOT NULL | The Cairo calendar date this closure is anchored to (`CairoDay.key`). |
| `whole_day` | `boolean` NOT NULL | |
| `starts_at` | `timestamptz` | NULL when `whole_day`; UTC instant otherwise. |
| `ends_at` | `timestamptz` | NULL when `whole_day`; UTC instant otherwise, strictly after `starts_at`. |
| `reason` | `text` | Optional, private to the owning professional (FR-016) — never selected by any query outside that professional's own pages. |
| `created_at` | `timestamptz` NOT NULL DEFAULT now() | |

**Constraints**
- `CHECK ((whole_day AND starts_at IS NULL AND ends_at IS NULL) OR (NOT whole_day AND starts_at IS NOT NULL AND ends_at IS NOT NULL AND ends_at > starts_at))`.

**Indexes**
- `availability_closures_professional_date_idx` on `(professional_id, cairo_date)` — "upcoming closures" list and the hide/restore read-time query (research R-02).

## Protection checks (Constitution IV, FR-007/FR-009/FR-011/FR-013)

None of these are database constraints across tables (an `EXCLUDE` or `CHECK` cannot reach across
`availability_slots` and `availability_closures`/`weekly_days_off`); each is a check inside the one server action
that would otherwise perform the change, before any write, and each is unit tested directly, against a real Postgres test schema (tasks.md "Open Technical Question: repo-test database"), not PGlite:

| Action | Refused when | FR |
|---|---|---|
| Delete or block a slot | its `state` is `held` or `confirmed` | FR-007 |
| Add a weekday to `weekly_days_off` | a future occurrence of that weekday has a `held`/`confirmed` slot | FR-009 |
| Add an `availability_closures` row | the date/range overlaps a `held`/`confirmed` slot | FR-011 |
| Any of the above | — | never writes to the protected slot itself (FR-013) |

## Visibility (FR-020)

Not a table. `canShowAvailabilityToClients` (contracts/visibility-check.md) is a pure function over the
professional's account role; it reads `profiles.role`, not these three tables, and is called by a later slice's
slot-listing query, not stored anywhere.
