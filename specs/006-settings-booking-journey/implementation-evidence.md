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

## Stage 1B authority, scope and prerequisites — 2026-12-31

The current owner instruction authorises **Stage 1B only**, with synthetic isolated verification and no commit or push. It supersedes the generic per-stage commit instruction for this turn. Stage 1A acceptance above remains historical evidence. Stage 1C, T027, Phase 2, production/real booking access, deployment and booking enablement are not authorised.

Before editing, HEAD was verified as `1c619b94ce08a15a7966cc89f9a02b2dcc4bac0f`, the index was empty, and the sole reported unstaged path was `tsconfig.json`. Its content diff was empty; Git reported an LF/CRLF warning only. The file was not modified. Git used command-local safe.directory overrides, without changing global configuration.

Applied `.claude/skills/speckit-implement/SKILL.md` with the owner's Stage 1B task filter. The prerequisite script selected the absolute feature directory `C:\sakinah\sakinah handoff\specs\006-settings-booking-journey` and returned research/data-model/contracts/quickstart/tasks. Windows required a process-local `-ExecutionPolicy Bypass` to run that unsigned repository script; no persistent execution-policy setting changed. `.specify/extensions.yml` is absent, so no implementation hooks apply. Existing Git/ESLint ignores were reviewed; the package is private and needs no publishing ignore file.

| Read-only checklist gate | Total | Checked | Unchecked | Disposition |
| --- | ---: | ---: | ---: | --- |
| requirements.md | 16 | 14 | 2 | CHK001/CHK016 remain the approved, documented technical-detail exceptions carried by spec/plan/tasks. Current Stage 1B authority proceeds with those exceptions; no markers changed and no engineering constraint waived. |

Read the root rules/constitution, approved spec/plan/tasks, data model, Settings contract, research, quickstart and accepted Stage 1A evidence. T002/T003's S01/S02 source dispositions are present in brief §§4.6/6/8; onboarding names/specialties and licence/approval/badge provenance remain separate. Installed Next guides rechecked: server-actions, data-security, caching and caching-without-cache-components. The profile page/actions authorise each request and use no shared private-data cache.

Exact Stage 1B sequence identified before editing:

| Task | Prerequisite | Delivered verification |
| --- | --- | --- |
| T006 | Accepted Stage 1A | US1 boundary/authority/compatibility cases; the initial corrected red run passed onboarding compatibility and failed the two profile suites because the 006 validator did not exist. No unsafe fixture was used for this red check. |
| T007 | T006, reconciled profile sources | Additive migration 0014, Drizzle fields/tables, harness registration and synthetic pre-editor mapping/collision-stop checks. |
| T008 | T007, T002/T003 | Shared public-name/experience/bio/gender/specialty/career/handle validation, Cairo-year rollover, exact duplicate precedence; onboarding validators unchanged. |
| T009 | T008 | Owner-approved read/save DTO, shared parent lock, authority/version reread, no-op, rollback and protected-field refusal. |
| T010 | T009 | Current/historical handle claim/rename/clear/reclaim, concurrent case claims and visibility-checked route resolution. |
| T011 | T010 | Public editor projection, custom-label search and listed-only filtering; combined controls/order and private exclusions preserved. Directory.tsx reuses the changed shared ProfessionalDetails component and needs no separate markup change. |
| T012 | T011 | Persisted profile editor using existing controls/tokens, ordered entries, optional/empty/error/reload/stale states and support-only licence guidance. |
| T013 | T012 | DRAFT Arabic/English neutral labels/errors/help; authored professional content remains untranslated. |
| T014 | T012, with T013 before execution | Synthetic unit/Chromium save/reopen/search/history/authority/provenance checks. |
| T015 | T013/T014 | Automated verification and six-cell captures recorded below. **Task remains unchecked pending actual owner visual/stage review. No commit is authorised.** |

T006–T014 are implementation tasks. Their checked state is technical verification, not owner acceptance, final copy approval or release permission. T015 and T027 remain unchecked. No other stage was started.

## Stage 1B changed files

| Files | Purpose |
| --- | --- |
| src/lib/db/schema.ts; drizzle/0014_professional_profile.sql; drizzle/meta/_journal.json | Independent editable public name/experience/version; ordered specialty/career entries; canonical handle registry and current-handle owner FK. Genuine approved values initialise existing profiles; no career/history is invented. Existing SQL migrations remain byte-identical to their pinned digests. |
| src/lib/validation/rules/professional-profile.ts | One client/server validator for the approved profile contract; no onboarding or booking-settings rule changes. |
| src/lib/professional/repo.ts; actions.ts; handles.ts | Narrow owner editor DTO, current server identity, post-lock approval/version checks, stable entry IDs, atomic save/rollback, historical ownership and conflict feedback. No fields for changing licence, account name, role, badge or approval. |
| src/app/[locale]/(professional)/pro/profile/page.tsx; src/components/professional/ProfileEditor.tsx | Replace the placeholder with persisted controls, keyboard reorder buttons and reread/retry handling. |
| src/lib/discovery/repo.ts; view.ts; src/components/discovery/ProfessionalProfile.tsx; src/app/[locale]/(public)/professionals/[professionalId]/page.tsx | Publish saved names/specialties/experience and ordered plain-text career entries; omit absent sections; search custom labels; resolve historical handles only after visibility checks. Public DTO excludes contacts, licence evidence, private destinations and editor-only IDs. |
| messages/ar.json; messages/en.json | DRAFT bilingual profile and career labels/help/errors. Exact copy approval remains T071/T072. |
| tests/unit/professional/profile.test.ts; handles.test.ts; compatibility.test.ts; persisted-fixtures.ts | Boundary, actor, persistence, concurrency, rollback, stable-ID, migration and unchanged-evidence checks. |
| tests/unit/discovery/repo.test.ts; view.test.ts | Custom-only discovery, listed filter separation, sorting and public allowlist checks. |
| tests/unit/booking/harness.ts; harness.test.ts; schema.test.ts; fixtures.ts | Register only new reviewed SQL/tables, verify old constraints and guards, support synthetic pre-migration fixtures, reserve handles in updated fixtures and partition e2e phone sequences by worker. No safety guard or historical migration weakened. |
| tests/e2e/professional-profile.spec.ts; discovery.spec.ts | Six-cell persisted editor/public/search checks; stale saves and historical hidden-link refusal. Discovery's old fixture now reserves its handle before using it. |
| scripts/run-e2e.mjs; next.config.ts | Give each guarded e2e run a disposable TypeScript config extending the untouched root config. Next's generated additions stay in .test-runs/<run-id>/tsconfig.json. Normal app configuration is unchanged. |
| specs/006-settings-booking-journey/tasks.md; implementation-evidence.md | Record verified tasks, actual checks and the owner-review stop. |

## Stage 1B protection and migration evidence

All SQL verification used PostgreSQL 19 on the guarded loopback **5433 / sakinah_test** disposable test target, with distinct per-run application/auth schemas removed afterwards. No migration runner targeting a real database was used. The local migration tests seed genuine synthetic approval/version values **before** 0014, then verify independent initial name/experience/listed specialties, current canonical reservation, zero invented career entries and unchanged licence evidence. A deliberately malformed legacy case drops only the handle check/index in its disposable fixture schema to admit case-colliding rows; 0014 then stops with SQLSTATE 23505 and the harness removes that schema. Valid pre-006 constraints already prohibit those collisions. Normal schema verification retains all historical constraints/triggers/RLS and the active-booking uniqueness index.

Every profile writer uses the existing `withProfessionalWriteLock` before protected reads. It does not touch slots/bookings/attempts or invert their lock order. Profiles, application versions and review decisions are not updated by the editor. Booking terms and their revision are not changed; the existing atomic terms-revision guard is retained. A synthetic confirmed booking preserves its complete row, original time/evidence and entitled joining URL after profile changes. The public badge still derives from the original approved licence check.

Synthetic tests cover guests, clients, applicants, rejected accounts, internal admins and other approved professionals; rejected reads return no editor DTO. Handle conflicts leave the losing profile/version untouched. Tests prove both rollback after a handle claim and rollback after account/specialty writes when career storage fails. An identical save keeps the editor version; stale saves require rereading. A reread resolves an uncertain response without overwriting newer state. Same-owner concurrent saves serialize; cross-owner handle claims yield exactly one winner.

## Stage 1B verification and owner review

Commands and final results are recorded with the retained capture links below. No full `npm run check`, Firefox or WebKit run belongs to this stage. The slice-wide check remains T075. Initial failures were setup/fixture assumptions or newly absent 006 behavior, not evidence of an earlier product regression: missing shell test environment/local-service access, pre-existing lowercase/unique-handle checks, old fixtures missing new handle reservations and duplicate worker phone sequences. Those fixtures were corrected without weakening runtime guards. Arabic text damaged by a shell encoding conversion during authoring was corrected before the successful browser runs; bilingual keys and Arabic text were then checked directly.

Owner review remains **PENDING** in all six locale/width cells. Automated checks and agent inspection do not constitute the owner's visual decision. Please review the editor and public-profile captures below for layout, wording, entry order, authored content, optional omissions and readable Western digits, then record acceptance or requested changes for Stage 1B. No database setup or secret sharing is needed to review the images. Synthetic accounts and the test server are cleaned up, so those temporary sessions are not a persistent demo.

No frozen reference, historical 005 spec/acceptance/task, release flag or secret file changed. There was no real data access/inventory, deployment, booking enablement, commit or push. Stop here for Stage 1B review; do not proceed to Stage 1C or T027.

Actual final checks:

```powershell
$env:SAKINAH_TEST_RUN_LOCAL_POSITIVE='1'
node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/unit/professional/profile.test.ts tests/unit/professional/handles.test.ts tests/unit/professional/compatibility.test.ts tests/unit/discovery/repo.test.ts tests/unit/discovery/view.test.ts tests/unit/booking/harness.test.ts tests/unit/booking/test-target.test.ts tests/unit/booking/schema.test.ts
npm run test:e2e -- --project=chromium tests/e2e/professional-profile.spec.ts tests/e2e/discovery.spec.ts
npx tsc --noEmit --incremental false
npx eslint src/lib/professional src/lib/validation/rules/professional-profile.ts src/lib/discovery src/components/professional src/components/discovery/ProfessionalProfile.tsx src/lib/db/schema.ts tests/unit/professional tests/unit/discovery tests/unit/booking/harness.ts tests/unit/booking/harness.test.ts tests/unit/booking/schema.test.ts tests/unit/booking/fixtures.ts tests/e2e/professional-profile.spec.ts tests/e2e/discovery.spec.ts scripts/run-e2e.mjs next.config.ts
git -c safe.directory='C:/sakinah/sakinah handoff' diff --check
```

- **Unit: 110 distinct targeted checks verified, zero skipped.** The final eight-file run passed 109 and exposed one remaining old booking-schema fixture that assigned a handle without reserving it. After adding that fixture reservation, reran `node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/unit/booking/schema.test.ts` with the same local-positive switch: **15/15 passed**. The other seven files had passed **95/95**; no runtime implementation change was needed for that fixture correction. These are focused runs, not a claim that the whole unit suite ran.
- **Chromium: 15/15 passed**, 2.0 minutes, both required files, on the final run `ff08782686f14f1b`. Six profile editor/public cells, custom-only search, invalid-save preservation, stale/reload, historical redirect/hidden refusal, existing discovery controls/filtering/picker and signed-in reuse passed. Editor axe checks report no violations; existing discovery accessibility checks pass. Optional end-year omission and markup-like plain text are asserted.
- The retained local receipt [.test-runs/ff08782686f14f1b.jsonl](../../.test-runs/ff08782686f14f1b.jsonl) records cleanup complete, `sakinah_test`/5433, exact schema pair, mailbox removed, **2 synthetic test-provider accounts and 2 local stand-ins removed**, zero storage objects. The provider was the guarded test project; no real account or real booking was accessed. Earlier successful focused runs were 66/66, 94/94 and 95/95 units, 15/15 combined Chromium and 7/7 refreshed profile Chromium; these are not additional distinct acceptance cases.
- TypeScript and changed-code ESLint completed with exit code 0. Direct profile translation-key parity/Arabic-text verification passed. Diff whitespace check passed. The root `tsconfig.json` still has no content diff and was never written by this work; Next-generated changes are in ignored per-run config files.
- Frozen references and historical SQL digests remain unchanged. HEAD remains the requested commit and the index remains empty. All edits are unstaged for owner review.

The following local PNGs were copied out of Playwright's replaceable `test-results` directory. They contain only synthetic data. Open each **editor** and **public** image; the picker images provide the related discovery regression view. All owner-decision cells are deliberately pending.

| Locale / width | Editor | Public profile | Discovery picker | Owner decision |
| --- | --- | --- | --- | --- |
| Arabic / 360 | [editor](../../.test-runs/ff08782686f14f1b/review/editor-ar-360.png) | [public](../../.test-runs/ff08782686f14f1b/review/public-ar-360.png) | [picker](../../.test-runs/ff08782686f14f1b/review/picker-ar-360.png) | Pending |
| Arabic / 768 | [editor](../../.test-runs/ff08782686f14f1b/review/editor-ar-768.png) | [public](../../.test-runs/ff08782686f14f1b/review/public-ar-768.png) | [picker](../../.test-runs/ff08782686f14f1b/review/picker-ar-768.png) | Pending |
| Arabic / 1280 | [editor](../../.test-runs/ff08782686f14f1b/review/editor-ar-1280.png) | [public](../../.test-runs/ff08782686f14f1b/review/public-ar-1280.png) | [picker](../../.test-runs/ff08782686f14f1b/review/picker-ar-1280.png) | Pending |
| English / 360 | [editor](../../.test-runs/ff08782686f14f1b/review/editor-en-360.png) | [public](../../.test-runs/ff08782686f14f1b/review/public-en-360.png) | [picker](../../.test-runs/ff08782686f14f1b/review/picker-en-360.png) | Pending |
| English / 768 | [editor](../../.test-runs/ff08782686f14f1b/review/editor-en-768.png) | [public](../../.test-runs/ff08782686f14f1b/review/public-en-768.png) | [picker](../../.test-runs/ff08782686f14f1b/review/picker-en-768.png) | Pending |
| English / 1280 | [editor](../../.test-runs/ff08782686f14f1b/review/editor-en-1280.png) | [public](../../.test-runs/ff08782686f14f1b/review/public-en-1280.png) | [picker](../../.test-runs/ff08782686f14f1b/review/picker-en-1280.png) | Pending |

**Current stop:** T006–T014 complete. T015's automated verification is complete, but the task stays unchecked until actual owner visual/stage review. T027 stays unchecked. No technical test blocker remains; DRAFT copy/final visual/legal/privacy/retention and separate release gates remain open as planned. There is no authority to commit, push, start another stage, deploy or enable booking.

## T015 follow-up — Save feedback fix, 2026-12-31

The owner authorised only the Stage 1B profile-editor feedback correction, preserving all existing uncommitted Stage 1B work. This follow-up supplements the historical verification above; it is not Stage 1B acceptance. No commit, push, next-stage work or production access is authorised or performed. T015 and T027 remain unchecked; tasks.md was not edited by this follow-up.

Applied `.claude/skills/speckit-implement/SKILL.md` with that narrow task filter. The prerequisite script selected this feature; extensions.yml is absent, so neither before nor after hooks apply. The read-only requirements checklist remains **16 total / 14 checked / 2 unchecked**, with the existing owner-required CHK001/CHK016 technical-detail exceptions preserved. Reviewed the project rules, feature plan/tasks, profile contract/data model/research/quickstart and installed Next `app/api-reference/directives/use-client.md` and `app/guides/server-actions.md`. Existing Node/ESLint ignore coverage remains sufficient. Git used only command-local safe.directory overrides.

Feedback now appears immediately above Save in the same action area. A nearest-edge scroll keeps that small area visible after feedback renders, without jumping to the top or moving focus to an error automatically. Validation also displays the same localized reason inline using the existing controls' error/ARIA support. A localized keyboard-operable link explicitly focuses the affected control. Collection errors use the same shared validator to locate the affected custom-specialty/career control; no new validation rule is defined in the editor. Existing client validation, server action, save/version/authority logic and rejection behavior remain unchanged. Handle conflicts also link to the handle control. Copy remains DRAFT pending the existing content gates.

### Files changed by this follow-up only

| File | Change |
| --- | --- |
| `src/components/professional/ProfileEditor.tsx` | Feedback beside Save, inline errors, focus link and control targeting; existing save/validation calls retained. |
| `messages/ar.json` | Arabic error-link label. |
| `messages/en.json` | English error-link label. |
| `tests/e2e/professional-profile.spec.ts` | Four feedback cases with immediate viewport captures, keyboard focus and saved-row preservation assertions. |
| `specs/006-settings-booking-journey/implementation-evidence.md` | This record and capture links. |

Other modified/untracked Stage 1B paths already existed before this follow-up and were preserved. No frozen reference, migration, root TypeScript configuration, secret file or release flag was edited. The index remains empty and HEAD remains `1c619b94ce08a15a7966cc89f9a02b2dcc4bac0f`.

### Verification results

All browser work used the existing guarded runner, local server **localhost:3005**, loopback **5433 / sakinah_test**, per-run disposable application/auth schemas and synthetic accounts only. The test authentication provider remains the existing guarded non-production test project; no real users or bookings were accessed. Mail stayed local and booking release flags stayed false.

```powershell
$env:SAKINAH_TEST_RUN_LOCAL_POSITIVE='1'
node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/unit/professional/profile.test.ts
npm run test:e2e -- --project=chromium tests/e2e/professional-profile.spec.ts
npx eslint src/components/professional/ProfileEditor.tsx tests/e2e/professional-profile.spec.ts
npx tsc --noEmit --incremental false
git -c safe.directory='C:/sakinah/sakinah handoff' diff --check
```

- **Unit: 19/19 passed, zero skipped.** The sandboxed attempt passed 15 validation checks but could not connect for four persistence checks. Repeating with authorised local-service access passed all 19; no test-target guard changed. This was an environment-access failure, not an earlier-stage regression.
- **Chromium: 11/11 passed, 2.0 minutes**, including the six existing editor/public-profile cells, four new feedback cells below, and stale-save/history/visibility protection. The sandboxed server startup was interrupted before the successful local-service-access run. No full check, Firefox or WebKit run was performed.
- **ESLint and TypeScript passed**, exit code 0. The initial lint warning for an unused destructured version variable was corrected before the final clean checks.
- Run [67a2431012eb432e receipt](../../.test-runs/67a2431012eb432e.jsonl) records **cleanup complete**, exact disposable schema pair, mailbox removed, **1 synthetic provider account and 1 local stand-in removed**, and zero storage objects.

Each four-cell test saves the synthetic name `Nour Feedback`, then submits invalid `Ab`. It asserts that the localized status and whole Save button are inside the viewport after each result, while the page remains more than 300px below the top. For rejection, the whole focus link must also be in view. **No scrolling, focus operation, reload or link activation occurs between either submission result and its screenshot.** Screenshots are viewport-only (`fullPage: false`), captured directly into the retained run review directory.

Only after the rejection capture does the test focus Save, press Shift+Tab to reach the link, and press Enter. It confirms focus on the invalid name input, `aria-invalid`, and the associated inline localized reason. It compares the complete saved professional-account row and ordered specialties/career rows before/after rejection, then reloads and confirms the saved name remains `Nour Feedback`. No horizontal overflow is present. The input retains its rejected draft until reload; stored values remain intact.

| Locale / viewport | Success visible | Validation visible | Keyboard link / inline reason | Saved values intact | Immediate success screenshot | Immediate validation screenshot | Result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Arabic / 360 × 800 | Pass | Pass | Pass | Pass | [success](../../.test-runs/67a2431012eb432e/review/feedback-success-ar-360.png) | [validation](../../.test-runs/67a2431012eb432e/review/feedback-validation-ar-360.png) | **PASS** |
| Arabic / 768 × 1024 | Pass | Pass | Pass | Pass | [success](../../.test-runs/67a2431012eb432e/review/feedback-success-ar-768.png) | [validation](../../.test-runs/67a2431012eb432e/review/feedback-validation-ar-768.png) | **PASS** |
| English / 360 × 800 | Pass | Pass | Pass | Pass | [success](../../.test-runs/67a2431012eb432e/review/feedback-success-en-360.png) | [validation](../../.test-runs/67a2431012eb432e/review/feedback-validation-en-360.png) | **PASS** |
| English / 768 × 1024 | Pass | Pass | Pass | Pass | [success](../../.test-runs/67a2431012eb432e/review/feedback-success-en-768.png) | [validation](../../.test-runs/67a2431012eb432e/review/feedback-validation-en-768.png) | **PASS** |

All eight captures were opened for agent inspection: the localized message, link where applicable, and Save button are readable above the fixed mobile/tablet navigation. This is technical verification, not owner visual acceptance. **STOP for owner review of these captures and the five-file follow-up. T015/T027 remain unchecked. No commit or push.**

## Owner acceptance and local Stage 1B commit — 2026-12-31

**Current owner decision: Stage 1B is accepted. T015 is complete; T027 remains unchecked.** This decision supersedes the earlier pending-review/no-commit dispositions above for one local commit only. It accepts the profile editor review recorded in the six-cell Stage 1B capture table and the four passing feedback checks: Arabic 360, Arabic 768, English 360 and English 768. Those checks and their eight immediate viewport screenshots are recorded in the T015 follow-up table above (run `67a2431012eb432e`): success/validation feedback visible beside Save without manual scrolling, keyboard link focusing the invalid field, associated inline reason and exact saved-value preservation. The original profile/public/search verification and screenshots remain recorded under run `ff08782686f14f1b`.

The owner authorises exactly one local commit named `feat: complete Slice 006 Stage 1B professional profile editor`, then STOP after verifying it. Stage 1B acceptance does not grant Phase 1 acceptance, final release-copy approval, Stage 1C/Phase 2 authority or booking enablement. T027 and later tasks stay unchecked. No push, production access, migration application, deployment or booking enablement occurs in this commit-only follow-up.

Reviewed the initially empty index, unstaged diffs and relevant untracked files against the Stage 1B changed-files table and feedback fix above. The approved commit contains exactly these 31 paths:

```text
drizzle/0014_professional_profile.sql
drizzle/meta/_journal.json
messages/ar.json
messages/en.json
next.config.ts
scripts/run-e2e.mjs
specs/006-settings-booking-journey/implementation-evidence.md
specs/006-settings-booking-journey/tasks.md
src/app/[locale]/(professional)/pro/profile/page.tsx
src/app/[locale]/(public)/professionals/[professionalId]/page.tsx
src/components/discovery/ProfessionalProfile.tsx
src/components/professional/ProfileEditor.tsx
src/lib/db/schema.ts
src/lib/discovery/repo.ts
src/lib/discovery/view.ts
src/lib/professional/actions.ts
src/lib/professional/handles.ts
src/lib/professional/repo.ts
src/lib/validation/rules/professional-profile.ts
tests/e2e/discovery.spec.ts
tests/e2e/professional-profile.spec.ts
tests/unit/booking/fixtures.ts
tests/unit/booking/harness.test.ts
tests/unit/booking/harness.ts
tests/unit/booking/schema.test.ts
tests/unit/discovery/repo.test.ts
tests/unit/discovery/view.test.ts
tests/unit/professional/compatibility.test.ts
tests/unit/professional/handles.test.ts
tests/unit/professional/persisted-fixtures.ts
tests/unit/professional/profile.test.ts
```

The reported `tsconfig.json` status is excluded and its bytes preserved (SHA-256 `BAFB35DAAC5AEDB4D371566FF6A5A4DF8882F6B81677B76135AB7C44125E7D84`); it has no content diff. Generated `.test-runs/`, `test-results/` and browser artifacts remain ignored and unstaged. No unrelated work is staged. Existing accepted unit/Chromium/TypeScript/ESLint results above remain the verification evidence; this follow-up changes only the acceptance documentation and T015 marker, so no application tests or database operations are repeated. The final commit gate is the exact staged file/diff review and `git diff --cached --check`, followed by verification of the new commit's parent, message, file list and remaining Git status. Stop after that verification.
