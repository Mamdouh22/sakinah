# Research: Discovery and Booking

**Date:** 2026-12-27. Read project rules/live sources/constitution, 005 spec, 004 plan/data model/research/contracts and all `src/lib/availability` files. Inspected schema, auth and test harness. The planning skill's research-agent step was used for an independent schema/auth review. No database contacted.

## R1 — B-02: existing professional parent row

**Decision:** `profiles(id = professionalId) FOR NO KEY UPDATE` in a short READ COMMITTED transaction, as a separate locking statement. Reservation and existing 004 `replaceWeeklyDaysOff` / `insertClosure` acquire it before authoritative reads and retain it through commit/rollback. Lock order: parent, slot, booking. Missing parent refuses. Choose `profiles` because every 004 availability row already references it, and it exists even when weekly-days-off is still absent/default.

**Lock-mode evidence:** PostgreSQL [Explicit Locking, section 13.3.2 and Table 13.3](https://www.postgresql.org/docs/current/explicit-locking.html#LOCKING-ROWS) confirms that `FOR NO KEY UPDATE` conflicts with itself but is compatible with `FOR KEY SHARE`. Foreign-key checks on child inserts take a key-share lock on the referenced parent: `FOR UPDATE` would block those unnecessarily. B-02 does not change the parent key. Booking and both 004 closure/day-off writers must explicitly take the same no-key-update lock before reads; the foreign-key lock alone does not enforce B-02. Keep slot/booking locks and READ COMMITTED ordering unchanged.

**Plain explanation:** only one conflicting write for this professional passes the gate at a time. The next sees the committed result. The gate exists even when the closure does not. Different professionals have different gates.

| Alternative | Assessment |
|---|---|
| Shared parent row (chosen) | Persistent identity, normal transaction lifetime, no lock-key namespace. Every relevant writer must participate. |
| Per-professional transaction advisory lock | Also solves the phantom with cooperative writers, but requires stable UUID-to-key mapping/namespace and lifetime discipline. No advantage over existing parent. Reject session advisory locks for pooled requests. |
| DB-level constraint for closure/day-off versus booking | CHECK cannot enforce cross-table absence safely. EXCLUDE covers ranges in one table, not the current separate closure/weekday/booking tables. A common occupancy table or constraint triggers with shared locks could work, but expands 004's model and duplicates rules. Reject for B-02; choose a constraint separately for FR-010. |
| Existing slot/closure row locks or booking-only recheck | Misses the absent closure row, or a write after the last recheck. Reject. |
| SERIALIZABLE on both writers | Viable with complete transaction retries, but more machinery than one existing row. REPEATABLE READ with stale pre-lock snapshots is not this design. |

PostgreSQL documents row/advisory lock behaviour in [Explicit Locking](https://www.postgresql.org/docs/current/explicit-locking.html), and fresh statement snapshots under READ COMMITTED in [Transaction Isolation](https://www.postgresql.org/docs/current/transaction-iso.html). Read eligibility in later statements after acquiring the lock. Cross-table CHECK limitations: [Constraints](https://www.postgresql.org/docs/current/ddl-constraints.html). Exact proof and 004 changes: [transactions](contracts/transactions.md).

## R2 — Database-enforced active owner

**Decision:** partial unique index `bookings_one_active_per_slot` on `bookings(slot_id)` for statuses `awaiting`, `review`, `rejected`, `confirmed`. Rejected receipt retains ownership until release; cancelled/expired do not. Never use a clock-dependent predicate. Preserve 004's all-state slot overlap EXCLUDE. Booking insert and conditional open-to-held update commit together. Unique attempt identity makes response-loss retries idempotent.

**Rationale:** direct concurrent inserts still cannot produce two active owners. PostgreSQL supports subset uniqueness with [partial unique indexes](https://www.postgresql.org/docs/current/indexes-partial.html).

**Rejected:** unique slot forever (prevents rebooking after release); application-only checks; expiry timestamp as implicit release. State transitions, not elapsed wall time alone, release ownership.

## R3 — Missing settings belong to 005 schema

**Decision:** additive `professional_accounts` fields; [data model](data-model.md) lists actual sources. Prices/policy remain absent until supplied; hold defaults to decided 24 and short notice to false. Synthetic development/test fixtures only. Future settings editor increments terms revision under the same lock.

**Rejected:** pretending 003 stored settings, mock-design prices, adding real editing screens, or reusing account terms acceptance as booking consent.

## R4 — Shared rules, shared lifecycle with 006

**Decision:** pure `booking/notice.ts` owns classification/deadlines; pure `booking/lifecycle.ts` owns event/booking/slot decisions and pending-review protection. `booking/eligibility.ts` composes visibility, availability, notice and completeness rules. New field rules extend existing `validation` exports with bilingual errors. Existing badge helpers use the approval's application version; public output exposes only boolean badge, never licence number.

**Rejected:** copied conditions in forms/actions/repositories; caller-specific suspension rule; 006's own second lifecycle. Conditional SQL persists decisions and provides concurrency defence, not another business-rule source.

## R5 — UTC and controlled time

**Decision:** all instants `timestamptz`; authoritative creation clock sampled after lock waits. Add elapsed milliseconds, never local wall-clock hours. Calendar grouping/display use `time.ts` and IANA `Africa/Cairo`. Snapshot notice class at creation rather than reclassifying during review. Fixed 2026 spring/autumn cases verified with local Node Intl are in quickstart.

**Rejected:** fixed UTC+02, device timezone, hidden clock reads in pure rules, invalid overnight DST sessions. The hold spans the transition; the session is daytime.

## R6 — Guest first and specific verified attachment

**Decision:** guest reservation commits before optional existing password/signup/confirmation. Server-side opaque continuation preserves context. Email confirmation is not sign-in; attachment requires authenticated verified email plus authority for that particular guest reservation. No contact-only attachment or account-wide sweep. Booking-origin signup neutralises duplicate email/mobile outcomes; ordinary signup keeps its established behaviour.

**Evidence:** `auth/redirects.ts` `safeNextPath` allows role areas, not arbitrary public reservation returns; `auth/actions.ts` confirmation currently loses return context. Both need narrow Stage 4 integration with hostile-return regression tests.

**Rejected:** reserve only after signup; claim by phone/email match; reveal duplicate-account errors in optional booking signup; arbitrary next URL; new auth system.

## R7 — Separate consent and current terms

**Decision:** two explicit booleans, independent timestamps and text/version/locale evidence. Server-issued terms offer carries revision, type-specific price, exact displayed policy and mandatory refund floor. Compare under parent lock to current revision/content. On mismatch return new terms, clear policy acceptance, create no hold; repeated edits repeat the process. Consent revision changes also require new consent.

**Rejected:** client-authoritative price, stale accepted checkbox, inferred consent, invented final privacy wording/retention/deletion. Q7 remains a release gate.

## R8 — Real Postgres race proof

**Decision:** dedicated test `SAKINAH_TEST_DATABASE_URL`, unique per-run schema, at least two independent connections and a coordinator. Existing 004 `max: 1` harness cannot demonstrate competing transactions. Pause actual repositories at controlled barriers, observe the second waiting on the parent, then release. Check returned outcomes and final rows. Missing test URL fails the required gate, not silently skips.

**Rejected:** PGlite for new tests, uncontrolled Promise races, sleep-based proof, or treating a test schema as permission to use the real project. No DB tests/migrations in this plan step.

## R9 — Framework, scope and gates

**Decision:** current app structure; installed Next layouts/pages and mutating-data guides read before APIs. Public DTO allowlists and server-authorised actions, no new RLS policies. No email/payment/expiry-service promise from 005. Routine full check once at slice end (CLAUDE.md early regression exception retained), separate targeted Chromium because current `check` script omits e2e.

**Rejected:** new API/auth service, production fixture settings, or silently resolving business/governance questions. Professional gender is permitted by constitution v1.0.1; use the owner-approved vocabulary from T006. Other technical decisions are resolved.

## Connected-test safety prerequisite

Use only owner-approved `SAKINAH_TEST_DATABASE_URL` for an explicitly approved local endpoint and database exactly `sakinah_test`; no fallback to or reassignment of `DATABASE_DIRECT_URL`. Complete T001–T005 approvals, then the full T009 audit and T010 offline rejection tests before ANY connected test, application-server startup or teardown. Verify local server/database identity and owner-enabled `btree_gist` before writes. SQL isolation alone does not isolate auth, storage or email. Both Playwright servers, all helpers and run-owned cleanup must pass the same provider gate. No rejected target is probed. The tasks document owns this gate; no connection is authorised by this document.
