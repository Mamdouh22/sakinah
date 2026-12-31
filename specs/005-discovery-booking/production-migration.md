# Slice 005 production migration evidence

**Completed 2026-12-31.** Owner approved T067 for implementation commit `c46be7a`, then gave a fresh explicit T007 yes limited to target/history verification, backup preparation, pending migrations 0010–0013 and read-only verification. Slice 005 is technically complete and migrated, not release-ready. The later [partial owner acceptance](owner-acceptance-pack.md) records C's conditional routine-copy acceptance, P/R's explicit legal/release deferral and S's accepted implementation order. Final legal/visual review and dependent release work remain outstanding; booking stays disabled.

## Target and prerequisites

- Verified project reference: `ciuvbqtjumkaazcneztm`, database `postgres`. The production app endpoint and the database session-pooler identity in the private configuration resolve to this same reference, distinct from the configured test project. Project reference is an identifier, not a credential. No management/dashboard connection was available; identity evidence came from the matching configuration and live SQL baseline, not a dashboard project-name lookup.
- Read-only inspection reported PostgreSQL **17.12** (`server_version_num=170012`), compatible with the column-specific `ON DELETE SET NULL` syntax, and installed `btree_gist`.
- All **10** `drizzle.__drizzle_migrations` entries through 0009 matched the local journal timestamps and SHA-256 SQL hashes, including service migrations 0002, 0003 and 0007. Baseline: 15 public tables, all RLS enabled, zero public policies. No booking tables or new settings columns already existed outside migration history.
- Exactly 0010–0013 were pending. The entire prerequisite/history/security inspection was repeated immediately before migration. No unexpected migration or baseline mismatch was found.

## Recovery point

- Full logical PostgreSQL custom-format archive created with `pg_dump 19.0`, **09:53:29–09:54:26 UTC**, before migration; exit 0, no warnings, **550,936 bytes**. No schema exclusions were used.
- Archive: `.test-runs/production-recovery-slice005-20261231/pre-0010.dump`. The ignored directory has inheritance disabled and access restricted to the workspace owner, execution identity and Windows SYSTEM. The archive, helper and raw local evidence are not committed or pushed.
- SHA-256: `687031a8729ba6e184da4b90ade5666b7d4a8816c854dd07a9e3f4b13a7bbb59`.
- `pg_restore --list` and a full archive read to `NUL` both exited 0. Verified application table/data entries, Auth user data, migration-history data and Storage object metadata. Archive digest was checked again before migration. This is archive validation, **not a restore rehearsal or confirmation of hosted PITR**.
- External Storage object bytes and cluster-wide role definitions are outside this logical database archive. This rollout changes neither. Restoring requires a compatible, appropriately provisioned recovery environment and a separately authorised recovery procedure.
- Keep the private recovery directory intact until the owner decides otherwise. Any later restore must be separately approved: first restore and verify in a separate recovery environment, then plan cutover and reconcile writes since the snapshot. Do not restore over the live project or remove migration-history rows automatically.

## Applied SQL

Prerequisite order: matching 0000–0009 baseline → 0010 → 0011 → 0012 → 0013.

| Applied file | Result |
|---|---|
| `drizzle/0010_professional_booking_settings.sql` | Added 10 professional profile/booking settings columns. Hold defaults to 24 hours, short notice to false and terms revision to 1; prices, policies and other optional values remain unset. |
| `drizzle/0011_bookings.sql` | Created three booking enums and the 37-column bookings table, profile references and RLS. |
| `drizzle/0012_booking_attempts_continuations.sql` | Created the two 12-column private attempt/continuation tables, references and RLS. |
| `drizzle/0013_booking_constraints.sql` | Installed checks, exact composite relationships, active-slot uniqueness, indexes and offer/settings guard functions/triggers. |

Used the installed Drizzle PostgreSQL migrator used by `scripts/migrate.ts`, through an ignored guarded helper; no application or migration source was changed. The helper verified the recovery archive and exact pending set before calling the migrator on a single connection. Lock timeout was 15 seconds; statement timeout was 120 seconds. All four SQL files and history records committed in the migrator's single transaction at **09:57:10 UTC**. No timeout or rollback occurred. No old migrations were replayed. No `db:push` was used.

The migration adds indexes/constraints on existing tables and therefore can take locks; this run completed within the configured bounds. There is no automatic down migration. Failure before transaction commit would roll back the pending SQL/history changes; after commit, prefer a separately reviewed corrective migration. A restore can discard later writes and needs its own approval.

## Read-only verification

Post-migration inspection completed **09:57:14 UTC** inside a read-only transaction. All **21** live-state checks passed; three further comparisons of the saved readback against the source SQL also passed, for **24/24 checks** total. These are migration verification checks, not newly run unit/e2e tests.

- All **14** history entries match local timestamps/hashes; zero migrations remain pending.
- **18** public tables have RLS enabled; **zero** public policies. All three new tables are empty.
- All 15 existing public-table row counts are unchanged. Existing column definitions, constraints, indexes and application triggers are preserved. This verifies counts and structure, not row-by-row data equality.
- All new column names/order and enum values match the source SQL. Professional settings defaults and all intentionally unset fields are correct; no prices/policies/handles were invented.
- All **43** final named `ADD CONSTRAINT` constraints are present and validated; all **5** explicitly created indexes and **2** new enabled triggers are present. Both guard-function bodies match the source SQL.
- Verified the active-slot unique index includes awaiting/review/rejected/confirmed and both exact column-specific slot/token deletion relationships are installed.
- Production source still has `releaseReady: false`. No configuration, application code, migration file, frozen reference or live product rule was edited. No data was deleted, no production test booking was created, and no deployment, booking enablement or Slice 006 work occurred.

## Retained test evidence and release decisions

T066 remains complete on the recorded evidence: tokens/translations/logical checks passed; interrupted lint completed successfully with two pre-existing warnings; typecheck passed; the 11 full-unit failures were resolved through focused passing runs. Final aggregate: **1,333 distinct passing unit cases**, **122 gated/skipped**, and **44 required Chromium cases** across accepted runs. This does not claim one uninterrupted green `npm run check`. No tests were rerun during production migration/documentation closeout.

Remaining release work only:

- **T064 — copy:** reviewed routine Arabic/English wording is approved in principle, with the suggested refund clarification, subject to legal and final visual review. No exact replacement bilingual refund sentence or completed owner visual cells were supplied. Source copy is unchanged; all applicable Arabic/English 360/768/1280 visual sign-off remains outstanding. See [owner decision record](owner-acceptance-pack.md).
- **T064 — privacy/consent/retention/deletion:** P/R are explicitly deferred legal/release blockers. No final legal text, retention period or new deletion promise is approved. Owner-supplied decisions and professional/legal review are still required at the live rule sources before release.
- **T065 — settings and dependent flows:** S accepts the proposed implementation order, not execution: settle C/P/R, schedule real profile/settings editors using the professional lock/terms-revision protocol, complete 006 payment/review/expiry/escalation/status/tracking and client/professional booking-created notifications, resolve owning-slice policy conflicts, then separate release review. No dates, later implementation or production enablement are authorised by this record.
- **Future owning-slice policy reconciliation:** suspension beyond protected confirmed entitlement; internal force-confirm versus professional-confirmed commission; day-8/day-3 billing blocks; general reversal versus the late-cancellation commission exception. Recommendation: resolve explicitly in `brief.md`/`commission.md` when those slices are planned. These did not block the schema-only rollout.

T007 permission was exercised only for this completed operation. Future real-project access requires a fresh explicit yes. T067 closes implementation, not release.
