# Slice 006 implementation evidence

## Authority and Stage 1A scope — 2026-12-31

The implementation instruction authorised T001 and T005 and Stage 1A only, with no commit or push during implementation. Stage 1A comprises T001–T005; T002–T004 were already completed under the recorded source-only exception. The subsequent owner decision accepts Stage 1A and authorises one local Stage 1A commit; see the acceptance record below. T027 remains unchecked. No Stage 1B/1C, Phase 2, legacy inventory, deployment or release action is authorised.

Before editing, reviewed CLAUDE.md, brief.md, commission.md, constitution 1.0.1, AGENTS.md, approved 006 spec, plan, tasks, Settings contract, source-alignment record and quickstart. Initial Git status was clean (Git requires a command-local safe.directory override for this workspace's different Windows owner; no global configuration changed).

Exact Stage 1A deliverables and gates from tasks.md:

- T001: installed guides, lock/terms/access/schema integration points, safe harness boundary and frozen constraints recorded here before code; checked against root instructions, test-target.ts and quickstart.
- T002 / S01: independent public name, post-approval specialties/duplicates/search and required experience in brief §§4.6/6/8, while account/application rules remain unchanged.
- T003 / S02: career years/order, bio, canonical handle history/clear/reclaim, support-only licence changes and language/gender alignment; preserve approval/badge/licence provenance.
- T004 / S03–S04: exact payment format checks, incomplete versus malformed saves, authored policies, creation snapshots/payment-only semantics, B12 support/per-booking link and combined-006 sequence; no 005 history edits.
- T005: isolated schema/fixture registration and new e2e filename selection in the named harness, fixture, runner, Playwright and setup files; run harness.test.ts and test-target.test.ts, prove unsafe-target refusal and distinct run schemas/mailboxes, record actual evidence, then STOP for review. Committing was forbidden during implementation; the subsequent acceptance instruction authorises one local commit.

## T001 preparation

Installed Node is v24.24.0. Read installed Next guides under node_modules/next/dist/docs/: app/guides/server-actions.md, app/getting-started/route-handlers.md, app/getting-started/caching.md, app/guides/caching-without-cache-components.md (the current config does not enable Cache Components) and app/guides/data-security.md. Actions are independently reachable POST entry points; authenticate/authorise each call, validate untrusted input and return narrow DTOs. Actions have a default 1 MB body limit. Route Handlers are not cached by default; private data requires request authorisation and must not enter a shared cache. No dependency upgrade or application endpoint change is needed in Stage 1A.

Existing integration points:

- src/lib/auth/guards.ts: verifiedLogin/getAccountState/requireProfessionalArea reuse session and professional-area rules; a role alone does not establish ownership or current approval. Future editors must recheck these under the write lock. React cache here is request memoisation, not a public/private shared data cache.
- src/lib/db/schema.ts: profiles and professional_accounts plus application_versions/review_decisions retain separate account/application and approved evidence. Existing discovery projection and onboarding validation remain unchanged in this stage. Additive editor schema belongs to T007/T017, not T005.
- src/lib/availability/write-lock.ts::withProfessionalWriteLock: transaction at READ COMMITTED; distinct SELECT profiles FOR NO KEY UPDATE before protected reads; retain parent → slot → booking → attempt/continuation order, post-wait authority/time/eligibility checks and database active-slot uniqueness. Existing booking/repo.ts uses this same helper.
- src/lib/booking/terms.ts: revisioned offer tuple, immutable offer history, separate policy/data acceptances; booking/repo.ts retains original reservation replay and whole-transaction collision retry. drizzle/0013_booking_constraints.sql guards terms revision and immutable evidence. Future changes to prices/policies/hold/opt-in and revision must be in one transaction under the shared lock; payment-only edits must not advance acceptance revision. No terms writer is changed here.
- tests/unit/booking/harness.ts: digest-pinned migrations 0000/0001/0004–0006/0008–0013 relocated only into run-owned schemas; service migrations 0002/0003/0007 excluded. Existing triggers, RLS and constraints remain required. No migration is added in Stage 1A; future schema stages must register their reviewed additions then.
- src/lib/db/test-target.ts: pre-client URL comparison/loopback DNS pinning; only port 5433/database sakinah_test; connected database/address/port/login/version/btree_gist checked before writes. No production target fallback. Use only disposable per-run application/auth schemas in that local test database.
- scripts/run-e2e.mjs → playwright.config.ts → tests/e2e/support/global-setup.ts: fresh run ID, schema pair, ledger and mailbox; preflight isolated providers; dev-file mail with external credentials cleared; fresh server, never reuse an owner's server. DST remains a separate exclusive clock/server run. Existing teardown removes only exact run-owned resources and records cleanup.

Frozen design/, design-system/ and prototype-reference/, historical 005 acceptance/tasks and existing migrations must not change. No .env.local values are printed or copied. No real accounts, storage, bookings or database operations, inventory, booking/consent enablement or production access are part of this stage. Synthetic test approval never satisfies legal/copy/retention/visual/release gates.

## T002–T004 prerequisite verification

Rechecked checked task definitions and the dated source-alignment evidence against current brief §§4.6/6/7/8/12/13 and approved spec US1.5–44, US2.1–29, Q1–Q14/B01–B12 and Settings contract. S01–S04 dispositions are present: independent public fields and preserved application limits; required experience; listed/custom duplicate precedence and discovery; Cairo year/order and handle reservations; support-only licence; exact B09/B10 and whole-save refusal; snapshots, shared-lock/atomic revision and payment-only exception; per-booking joining link and combined slice sequence. No Phase 1 source discrepancy found. T002–T004 stay complete; remaining source/release gates stay open.

## T005 implementation and verification

Completed T001/T005; reverified T002–T004. Stage 1A owner acceptance is recorded below.

Changed files and purpose:

| Files | Change |
| --- | --- |
| tests/unit/booking/harness.ts | Explicit reviewed 18-table registry, exact table/RLS verification and matching application/auth schema-pair guard. Existing migration digests, constraints, triggers, service exclusions and target guards retained. No new migration or editor table. |
| tests/unit/booking/fixtures.ts | Approved fixture exposes its existing reviewer/application/decision IDs for provenance assertions; synthetic wrong-actor fixtures create no approval. |
| scripts/run-e2e.mjs, scripts/e2e-run-context.mjs, scripts/e2e-run-context.d.mts | Fresh run context allocation is directly testable; distinct schema pair/ledger/mailbox, with stale inherited DST/discovery selectors reset at launcher entry. Workers still inherit the coordinator's chosen mode. |
| playwright.config.ts, tests/e2e/support/spec-selection.ts | Explicit 006 profile/settings/journey and preparation-smoke filenames select fresh port-3005 app; Windows paths supported; existing discovery/booking/availability selection and exclusive DST behavior retained; gallery build excluded for 006. Registration does not implement future journeys. |
| tests/e2e/support/global-setup.ts | Setup receipt includes reviewed migration indices/table registration; existing provider preflight and schema ownership checks retained. |
| tests/unit/booking/harness.test.ts, tests/unit/booking/test-target.test.ts | Test manifest-to-table registration, matching schema pairs, independent run paths, spec selection/exclusive DST, unsafe target refusal, two actual local schema runs, synthetic approval provenance and absent wrong-actor approvals. |
| tests/e2e/settings-harness.spec.ts | Stage 1A smoke proves wrapper → isolated app/schema setup → synthetic fixtures → Chromium page load → exact cleanup. Does not test future editor UI or authorise bookings. |
| specs/006-settings-booking-journey/tasks.md, implementation-evidence.md | Record completion, verification and explicit review stop; all later tasks remain pending. |

Actual verification on 2026-12-31:

```powershell
$env:SAKINAH_TEST_RUN_LOCAL_POSITIVE='1'
npm test -- tests/unit/booking/harness.test.ts tests/unit/booking/test-target.test.ts
npm run test:e2e -- --project=chromium tests/e2e/settings-harness.spec.ts
npx eslint scripts/run-e2e.mjs scripts/e2e-run-context.mjs playwright.config.ts tests/e2e/support/global-setup.ts tests/e2e/support/spec-selection.ts tests/e2e/settings-harness.spec.ts tests/unit/booking/harness.ts tests/unit/booking/fixtures.ts tests/unit/booking/harness.test.ts tests/unit/booking/test-target.test.ts
npx tsc --noEmit --incremental false
git -c safe.directory='C:/sakinah/sakinah handoff' diff --check
```

- Unit result: **47 passed, 0 skipped, 2 files**. This includes both local-positive tests: existing reviewed SQL application/constraint/RLS/trigger checks and the new two-run synthetic-fixture isolation/provenance check. Harness cleanup completed for each local run. Historical SQL files were verified by their existing pinned digests; no db:migrate or service SQL was run.
- Chromium result: **1 passed**, 28.3 seconds, port 3005. Run `1422567c6d084334`; retained local receipt `.test-runs/1422567c6d084334.jsonl`: cleanup complete, database sakinah_test/port5433, exactSchemaPair=true, mailboxRemoved=true, providerAccounts=0, localStandIns=0, storageObjects=0. No external provider resource was created or accessed by this smoke; all identity fixtures were in the local run schemas.
- ESLint initially reported an existing unused setup variable; removed that unused assignment while retaining the preflight call. Rechecked that file: clean. Other changed code passed lint. TypeScript passed with no diagnostics. Diff whitespace check passed.
- Initial sandbox attempt: 45 offline checks passed; both local positives failed at identity connection before schema writes because the sandbox could not reach the local service. Initial sandbox Chromium startup was interrupted before verification. Repeated the authorised checks with reviewed local-service access; all above checks passed without weakening guards. The Windows PostgreSQL 19 service was running. This was an environment access failure, not an earlier-stage regression, so no full check was warranted.
- Next dev temporarily appended test output directories to tsconfig.json; those generated additions were removed. No intended configuration change there. No Next upgrade reminder required an upgrade; no dependencies changed.

No Stage 1A acceptance criterion remains technically unverified. Planned profile/Settings boundary, save, shared-lock race, revision and visual criteria belong to later stages and are not claimed here. Shared-lock/atomic-revision runtime code was untouched. During implementation no full npm run check, Firefox/WebKit, production access, real data/storage operations, legacy inventory, deployment, booking enablement, commit or push occurred.

## Owner acceptance and local commit — 2026-12-31

**Stage 1A: ACCEPTED.** The owner explicitly stated: “Owner decision: Stage 1A is accepted.” The same instruction authorises recording this acceptance and creating one local commit with message `test: establish Slice 006 Stage 1A settings harness`. This supersedes the implementation turn's no-commit restriction for this single commit only. No push or next-stage work is authorised.

The commit scope is exactly the 13 files in the changed-files table above. Reviewed the staged and unstaged changes against that table; the index was initially empty. tsconfig.json appeared in initial status but had no content diff and is excluded from staging. No unrelated work is included. The accepted implementation's test results above remain the verification evidence; this follow-up changes only acceptance documentation and does not rerun application tests or access any database.

The smoke is infrastructure preparation only; there is no new editor screen to review yet. T027 remains unchecked: Stage 1A acceptance is not Phase 1 acceptance or release approval. Stop after reviewing the exact staged diff, running `git diff --cached --check`, creating the single local commit and verifying its committed file list and final Git status. Stage 1B requires the owner's next instruction.
