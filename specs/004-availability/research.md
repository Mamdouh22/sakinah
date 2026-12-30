# Research: Professional Availability

Each decision resolves one technical-context unknown or one place the spec leaves "how," not "what," open. Owner
decisions (spec Open Questions 1–3) are not re-decided here.

## R-01: No-overlap is a database `EXCLUDE` constraint, covering every slot state

**Decision**: `availability_slots` gets `CREATE EXTENSION IF NOT EXISTS btree_gist;` then
`EXCLUDE USING gist (professional_id WITH =, tsrange((starts_at AT TIME ZONE 'UTC'), (starts_at AT TIME ZONE 'UTC') + make_interval(mins => duration_minutes::int), '[)') WITH &&)`,
with no `WHERE` clause restricting it to particular states. (The range is built on the UTC wall-clock value because `timestamptz` arithmetic is session-time-zone dependent and Postgres refuses it in an index expression; see data-model.md.)

**Rationale**: Technology Constraints already says "Double-booking is prevented by a database constraint, not
application code alone." FR-004 rejects a new slot that "overlaps any existing slot for that professional" without
qualifying by state, and a `blocked` slot still represents time the professional has reserved without disclosing why
— it must not be double-booked either. One constraint, no state filter, is simplest and matches the FR's own wording.

**Alternatives considered**: An app-level overlap query before insert (rejected: exactly the pattern the constitution
forbids relying on alone; a race between two requests could still double-book). A constraint scoped only to
`open`/`held`/`confirmed` (rejected: would allow a slot to overlap a `blocked` one, which breaks "block it to hold
time without disclosing why").

## R-02: A closure never writes to a slot row; visibility is computed at read time

**Decision**: `weekly_days_off` and `availability_closures` are independent of `availability_slots`. "Is this `open`
slot currently hidden" is answered by a query — does its Cairo calendar date fall in `weekly_days_off.weekdays`, or
inside an `availability_closures` row for that professional — not by a stored flag on the slot.

**Rationale**: FR-012 says closures must hide slots "without altering the underlying slot records," and removing a
closure must restore "100% of the `open` slots it had hidden, unchanged" (SC-006). Computing visibility at read time
makes restoration exact by construction — there is nothing to restore, because nothing was changed. It also means
the later booking slice's slot-listing query is the one place both rules apply, matching FR-019 (a later slice reads
slot state and identity without redefining it).

**Alternatives considered**: A `hidden_by_closure_id` column on the slot, updated when a closure is added/removed
(rejected: two closures can cover the same date — spec Edge Cases — so a single-column pointer cannot represent
"still hidden by the other one" without extra bookkeeping that the read-time query gets for free).

## R-03: FR-020's visibility check takes only the role today; it is shaped to grow one parameter, not one call site

**Decision**: `canShowAvailabilityToClients(professional: { role: Role }): boolean`, returning `true` only for
`role === "professional"`, in `src/lib/availability/visibility.ts`. Every future caller (the booking slice's
slot-listing query) imports this one function.

**Rationale**: FR-020 requires "one server-side check... that takes the professional's account status as its input,"
implemented for `applicant`/`rejected`/`professional` only, with the suspension rule (Open Question 1) addable "by
changing this one check, without changing slot data or its shape." Keeping the function's shape a plain object today
(rather than just a bare `Role`) means adding `suspendedAt: Date | null` later is a type change at this one
declaration and its one call site, not a new parameter threaded through callers that do not exist yet.

**Alternatives considered**: Returning the check as a database view or row-security policy (rejected: Technology
Constraints and Constitution V put authorisation in server code, not Supabase row rules).

## R-04: Cairo wall-clock → UTC conversion is one new function in the existing `src/lib/time.ts`

**Decision**: Add `cairoWallClockToUtc(day: CairoDay, hour: number, minute: number): Date`, using the same
`Intl.DateTimeFormat`-based technique the file already uses for `cairoDay`/`dayNoon` — format a trial UTC instant in
the `Africa/Cairo` zone, read back the actual offset that zone applies on that calendar date, and adjust once. No
date library is added.

**Rationale**: `src/lib/time.ts` already resolves the zone by name (Constitution III) and is the single place slice
002/003 do time math; adding to it, rather than a new module, keeps one place that can be wrong. The technique
(format, read offset, adjust) is a one-step fixed point for any IANA zone's current rule, because `Intl` already
carries the platform's time zone database, including Egypt's historical changes.

**Alternatives considered**: A date-handling package such as `date-fns-tz` or Luxon (rejected: `src/lib/time.ts`
already solves this with `Intl` alone for the read side; adding a package only for the write side would mean two
techniques for one concern, and slice 003's research R-10 already rejected adding packages where ~40 lines of
platform-API code are enough).

## R-05: The 06:00–22:00 window and 15-minute step stay in application code; duration range and no-overlap stay in the database

**Decision**: `src/lib/validation/rules/slot-window.ts` (06:00–22:00 Cairo local, 15-minute boundary) and the past-date
check run in TypeScript against a `CairoDay`/wall-clock pair. The duration range (30–120 minutes) is enforced both as
a `CHECK (duration_minutes BETWEEN 30 AND 120)` in `0009_availability_constraints_rls.sql` and in the shared
validation module (so the same message serves a pre-submit check and a server rejection).

**Rationale**: A `CHECK` constraint sees only the stored UTC instant, not which IANA zone the professional meant it
in; resolving "is this 06:00–22:00 in Cairo" inside Postgres would need `AT TIME ZONE 'Africa/Cairo'` repeated in a
constraint, which is fragile to get right and duplicates the exact logic `cairoWallClockToUtc`'s caller already has
before the instant is ever built. The duration range, in contrast, is a plain number comparison with no timezone
involved, so the database constraint catches it even if a future write path forgets to call the shared rule
(defence in depth, same spirit as R-01).

**Alternatives considered**: Enforcing the window entirely in the database via a generated column (rejected: adds
complexity for a rule that is already guaranteed by the one server action that is the only path to writing a slot;
Constitution IX asks for the rule in code a unit test can reach, which this already satisfies without a generated
column).

## R-06: This slice's migrations and cron are additive only

**Decision**: New migrations are numbered `0008_availability_tables.sql` (generated) and
`0009_availability_constraints_rls.sql` (hand-written: extension, `CHECK`s, the `EXCLUDE` constraint, indexes, row
security on with no policies — same pattern as `0001`/`0006`). No existing migration file is edited. No new
`pg_cron` job is scheduled and no new Supabase Vault secret is read or written; `0002_cron_jobs.sql` (slice 002) and
`0007_onboarding_cron.sql` (slice 003) are untouched.

**Rationale**: This slice has nothing that needs a scheduled job — no file cleanup, no time-based sweep — so there is
nothing to add to `pg_cron`/`pg_net`/Vault, and the plan should say so explicitly rather than leave it implied.

**Alternatives considered**: None; this is a confirmation, not a choice between options.

## Backlog (open items, not part of this slice's stages)

Same convention as slice 002's backlog (B-01 there). Recorded at the end of Stage 1, 2026-12-23.

**B-01. FR-005 (midnight-crossing refusal) cannot currently be triggered.** The latest allowed start is 22:00 and the longest allowed slot is 120 minutes, so a slot that passes the window and duration rules ends at 24:00 at the latest and never crosses midnight. The check stays (`crossesMidnight` in `src/lib/availability/slots.ts`) with its own unit test, so FR-005 still holds if either limit changes later. Do not remove it as dead code.

**B-02. Race between the protection checks and a booking.** The weekly-day-off check (FR-009, `replaceWeeklyDaysOff`) and the closure check (FR-011, `insertClosure`) read the professional's existing `held`/`confirmed` slots and then write, in one transaction but without a lock or a re-check. A booking made in the gap between the read and the write could slip through, leaving a closure or day off over a booked slot. To be addressed by whichever slice builds booking, for example by locking the professional's future protected slots (`SELECT ... FOR UPDATE`) in these transactions, or by re-checking at booking time that no closure or weekly day off covers the slot.

**B-02 VERIFIED — 2026-12-30, slice 005 Stage 2B (owner-confirmed).** The paragraph above preserves the original finding. Reservation and closure/weekly writers now share the existing professional parent `FOR NO KEY UPDATE` gate before protected reads at READ COMMITTED; slot/booking updates remain atomic with exact owner/version checks. All 42 real PostgreSQL race cases passed, including both writer orders, absent/default weekly rows, phantom closure INSERTs, rollback, direct duplicate-owner uniqueness, guarded delete/block and unrelated same-professional FK INSERT progress. Required repository/action and four Chromium refusal regressions also passed, with cleanup confirmed. See [005 Stage 2B closing evidence](../005-discovery-booking/tasks.md#stage-2b--reservation-lifecycle-and-b-02-proof) for counts and the complete acceptance map. The implementation does not rely on slot-row locks or rechecks alone. B-06 remains deferred; T007 real-project permission remains a fresh gate. The Stage 2B manual commit and post-commit owner review remain pending at this closeout.

**B-03. RESOLVED 2026-12-24 (Stage 6). Was: "360 keyboard only: block, unblock and delete (ar)" failing in a full-file run of `availability-keyboard.spec.ts` but passing alone.** Not flaky, and not a parallel-load issue: a test bug that only showed when an earlier test had left data behind. **Root cause:** the day list (`Dropdown`) always opens with its first option (Sunday) highlighted. The wide variant of the test passed 3 arrow-key steps to reach its day; the 360 variant passed 0, so its time was always added to Sunday, never to the Thursday it meant to use. Run alone this went unnoticed, because after an add the agenda jumps to the day just added to and shows "1 time". In the full file, the 768 test had already put a 10:00 time on that same Sunday (same shared account, same week), so the add was refused as an overlap and the agenda stayed empty. **Fix (test only):** the test now steps down to its own day (`dayIndex`) and asserts that the day it owns is the selected one after the add; the 360 "add a time" test got the same assertion. No product code changed. **Separate observation, not changed here:** the day list opens on its first option rather than on the currently selected day (the usual listbox pattern highlights the selected one). Left as is, because the existing tests rely on counting steps from the top; it is an owner decision whether to change it.

**B-04. RESOLVED 2026-12-24 (fix commit `16dbe4c`). Was: part-day closure band drawn one hour too tall on the last Thursday of October (a 25-hour day) when the closure ended after 23:00.** The height came from elapsed time instead of Cairo wall-clock minutes. It is now sized from wall-clock minutes, like `slotRows`. Rendering only; stored instants, `cairoWallClockToUtc` and the overlap checks are unchanged. Covered by `tests/unit/availability/closure-band.test.ts`.

**B-05. OPEN, cosmetic (logged 2026-12-24). The closure and weekly-hours day dropdown opens on its first option (Sunday) instead of the currently selected day.** A minor accessibility nit, not a functional bug, and not fixed. Split out from the "separate observation" at the end of B-03. Existing tests count arrow-key steps from the top, so changing it means updating them. Owner decision whether and when to change it.

**B-06. OPEN, deferred by owner 2026-12-27: slot creation versus a new closure/day off.** Slice 004 `addSlotCore` checks closures/weekly days before its independent INSERT. A closure can commit in that gap, after which creation may report success for an open slot now hidden by the closure. This is distinct from B-02: it creates no held/confirmed booking and does not affect the booking invariant. Owner explicitly defers the repair beyond 005; timing/owning implementation slice remains backlog work. Do not gate every slot insert: 005 T031 must retain unrelated same-professional INSERT progress while a booking/closure/day-off gate is held. A future repair must preserve that progress and define the overlapping schedule proof. No code fix or stronger guarantee is claimed here.
