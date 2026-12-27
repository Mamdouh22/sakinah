# Contract: Transactions, B-02 and Single Ownership

This is a design contract, not executable migration/application code.

## Common write gate

`withProfessionalWriteLock(tx, professionalId)` in proposed `src/lib/availability/write-lock.ts` obtains `SELECT id FROM profiles WHERE id = professionalId FOR NO KEY UPDATE` on the same connection/transaction as subsequent reads/writes. It fails if parent is absent. READ COMMITTED is explicit. The lock query is a separate statement before eligibility reads; never prefetch authoritative state and reuse it after waiting. Gate participants in the writer matrix lock parent before any slot/booking row; multiple parent IDs, if ever needed, are sorted. No network/email/auth-provider calls inside this transaction.

The parent is the shared exclusion point, **not** the closure row or weekly-days row. Weekly days remain lazily created. Missing rows/defaults and phantom closure INSERTs are covered because reservation and closure/day-off gate participants first lock the existing parent.

Use `FOR NO KEY UPDATE` for this parent gate: it conflicts with another such lock, preserving exclusion between booking and closure/day-off writers, but allows the `FOR KEY SHARE` lock from unrelated child foreign-key inserts. No parent key is changed. Every conflicting writer must explicitly acquire this gate; an implicit foreign-key lock is insufficient. Evidence: PostgreSQL [row-level lock modes and Table 13.3](https://www.postgresql.org/docs/current/explicit-locking.html#LOCKING-ROWS).

## Writer matrix

| Writer category | Operations | Required protocol |
|---|---|---|
| Gate participants | reservation; replaceWeeklyDaysOff; insertClosure; shared lifecycle persistence | Same parent gate before authoritative reads; parent → optional live slot → booking, then attempt/continuation as required. Weekly replacement gates removals too. |
| Guarded single-row writers | moveSlotState; deleteOpenSlot | Atomic owner/state predicates, row locking and re-read on failure; no later parent acquisition. |
| Free-time-only | deleteClosure | Owner-filtered deletion only; no parent gate required. |
| Unrelated insert | slot creation (004 addSlotCore) | Intentionally not gated; preserve unrelated same-professional insert progress. Existing creation-versus-closure race is deferred as B-06. |

Future settings/closure-update writers participate in the parent gate before reads and revision changes. Synthetic settings writers prove that protocol; real editors remain outside 005.

## Explicit slice 004 changes (Stage 2)

- `src/lib/availability/repo.ts::replaceWeeklyDaysOff`: first lock parent inside its existing transaction, then read current weekdays/default, compute additions using existing rule, read protected slots, call `findProtectedOccurrences`, and only then upsert. Capture protection clock after lock wait via injected clock; adapt the current pre-sampled `now` argument accordingly.
- `src/lib/availability/repo.ts::insertClosure`: first lock parent inside existing transaction, then read candidates and call existing `findProtectedOverlaps`, then insert only if allowed. Whole/part-day overlap remains half-open; private reason never leaves owner view.
- `src/lib/availability/closure-actions.ts` / `actions.ts`: retain existing professional/ownership checks and pass clock/transaction dependencies; do not duplicate protection conditions. Existing typed refusal/count/date feedback and bookings-area navigation remain (US3.3); specific-booking navigation is deferred to 006.
- Existing `moveSlotState` and `deleteOpenSlot` retain atomic owner/state WHERE predicates. Booking locks slot and conditionally updates `open`; PostgreSQL row locking makes a concurrent block/delete and hold mutually exclusive. Re-read current slot on failure to return protected/unavailable outcome without stale success. These guarded single-row writes do not acquire the parent gate after a slot lock; they do not solve the separate closure phantom on their own.
- Closure removal only frees time and may keep its owner-filtered delete. Weekly replacement always locks even when removing days. Future closure updates/settings writers must use the same gate. No editing bypass or raw production SQL writer is part of the authorised application workflow.

Own tests: targeted existing 004 rule/action/repository cases plus new race tests below. Do not mark B-02 resolved merely because the booking code rechecks availability.

## Reservation transaction

1. Outside transaction resolve authenticated account/guest capability; validate input through shared modules. Identity never comes from request client ID. Do not check account existence from contact details.
2. Resolve and authorise the attempt first by a non-locking lookup, including its successful booking identity. This is a hint, rechecked under lock, not authority from a supplied ID. For an existing success, use durable `bookings.professional_id` and immutable snapshots; do not require a live slot. Lock parent first, then the live slot only if present, then booking and attempt; recheck authority/fingerprint. Exact replay returns the original reference/cutoff and current state even after terminal release and open-slot deletion. Changed payload refuses; never extend or reopen a hold.
3. For a new reservation, begin READ COMMITTED, lock the professional parent, then re-read/lock the selected live slot and verify owner, then lock the attempt. Recheck for a concurrent success after waiting; if found, restart the successful-replay branch in parent-first order. A missing live slot refuses only a new reservation. All attempt/offer mutations take the parent gate before attempt locks; never hold an attempt lock while requesting a parent/slot/booking lock.
4. Sample injected clock after lock acquisition. Read professional/settings and current closures/weekly defaults in this transaction. Call shared visibility, settings completeness, eligibility and notice rules, not copied conditions. Compare server-issued accepted offer against authoritative current terms and consent version. Terms mismatch returns new offer and no booking/hold; requires new explicit acceptance.
5. Insert `awaiting` booking with explicit injected `created_at`/`updated_at` (never rely on database timestamp defaults), current immutable snapshots and independent acceptance evidence. Update existing slot from open to held with owner/state predicate. Require exactly one updated row. Unique active-owner/attempt/reference constraints enforce persistence. A reference collision retries with another generated code in a savepoint or whole transaction; other violations are not swallowed.
6. Commit both writes or neither. Return allowlisted summary/reference/cutoff only after commit. Capability remains scoped to that reservation. On timeout/deadlock, roll back and return retryable outcome; any retry reruns the whole transaction with same attempt and new authoritative clock. Never report success before commit.

Read listings may become stale immediately; write-time rules decide. Expiry passing alone does not free a slot: only 006's guarded lifecycle write releases it. No automatic expiry built into the picker or reservation action.

## Both operation orders (US3.1–2)

| Schedule | Required outcome |
|---|---|
| Day-off transaction locks parent, reads no protected slot, pauses before upsert; booking starts | Booking waits before eligibility read. Day off commits. Booking resumes, reads newly closed weekday and refuses. |
| Booking locks parent, reads no weekday conflict, pauses before hold; day-off update starts | Day-off writer waits before protection read. Booking commits held. Writer resumes, sees protected occurrence and refuses entire update. |
| Closure locks parent, reads no protected slot, pauses before INSERT; booking starts | Booking waits. Closure commits. Booking's subsequent read sees closure and refuses. |
| Booking locks parent, reads an empty closure set, pauses; a brand-new overlapping closure INSERT is requested | Closure writer cannot pass parent lock, even though no closure row existed. Booking commits held. Closure resumes, reads held slot and refuses. This is the phantom test. |
| First operation rolls back | Waiter reads committed state and may succeed; no orphan hold or partial day-off update. |

Repeat closure cases for whole day, partial overlap at either end, complete containment, and exactly adjacent non-overlap. Repeat weekday case with no `weekly_days_off` row and with existing custom set. Preserve earlier held and confirmed bookings. Neither operation may return success for an incompatible final pair.

## Real Postgres race-test contract

Use dedicated test `SAKINAH_TEST_DATABASE_URL` only, unique schema and migrated constraints. At least two independent postgres-js connections (not one max:1 queue); coordinator observes backend/lock state. Inject test-only barriers after actual lock/read and before write in repository dependencies, never production public controls. Start second writer, assert blocked at common parent, release first, then assert both return values and all rows. Use bounded test timeouts, not sleep duration as evidence. Tests fail if second operation completed incompatibly; do not silently skip for missing DB.

**Unrelated slot insert progress:** pause an actual booking transaction after it acquires the parent gate. On an independent connection, INSERT and commit a valid, non-overlapping slot for the same professional, with the real foreign key to `profiles` enabled and without explicitly acquiring the B-02 gate. Assert that this completes while the first transaction is still held at the barrier, within a bounded timeout; then release it and verify both final outcomes/rows. Repeat with the parent gate held by each 004 closure/day-off writer, using a slot outside the affected dates/weekdays. This proves foreign-key checks do not block unrelated slot creation. Retain the competing booking/closure/day-off waiting tests above to prove mutual exclusion.

**Deferred overlapping creation schedule (B-06):** `addSlotCore` reads no closure/day off, pauses before its independent INSERT; an overlapping closure commits after seeing no protected booking; the open-slot INSERT then commits and may report success although hidden by that closure. Neither row is held/confirmed, so this does not defeat the booking invariant. Owner deferred this existing 004 race on 2026-12-27; no fix or stronger add-slot guarantee is claimed in 005. T031 retains its unrelated-slot-insert-not-blocked proof and records this separate schedule, not a requirement that the overlapping insert refuse. See [004 backlog B-06](../../004-availability/research.md#backlog-open-items-not-part-of-this-slices-stages).

Additional proofs: same slot/two distinct attempts yields one active booking; direct concurrent inserts trigger named unique index; same attempt replay preserves reference/deadline; different professionals are not blocked by the common protocol; rollback leaves neither orphan; failed block/delete does not falsely succeed; Q9 settings edit holds parent and increments revision before booking sees it; settings edit after hold does not change snapshots. Direct unauthorized reads/forged owner must fail in server code. No new RLS policies.

## Connected-test safety prerequisite

Use only owner-approved `SAKINAH_TEST_DATABASE_URL` for an explicitly approved local endpoint and database exactly `sakinah_test`; no fallback to or reassignment of `DATABASE_DIRECT_URL`. Complete T001–T005 approvals, then the full T009 audit and T010 offline rejection tests before ANY connected test, application-server startup or teardown. Verify local server/database identity and owner-enabled `btree_gist` before writes. SQL isolation alone does not isolate auth, storage or email. Both Playwright servers, all helpers and run-owned cleanup must pass the same provider gate. No rejected target is probed. The tasks document owns this gate; no connection is authorised by this document.
