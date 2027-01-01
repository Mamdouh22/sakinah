# Slice 006 implementation evidence

## Stage 1B profile-screen design alignment - 2027-01-01 - PASSED

Owner-requested, read-only alignment of `ProfileEditor.tsx`/`pro/profile/page.tsx` with `design/screens/admin-profile-web.dc.html` (never copied; read only for layout/copy/states), after a prior turn's design-comparison report. No database, migration or validation-rule change. `design/`, `design-system/`, `prototype-reference/` and `phase2.md` were not touched.

Changes: two-column layout at >=768px (general info + specialties left, career right), single column below that; header row with title, a conditional "preview public page" link (`/professionals/<handle-or-id>`, shown because that route already exists) and, directly under it, the save button plus the saved/error status message and "go to error" link — all reachable without scrolling, replacing the previous bottom-of-form placement; career entries now render as read-only cards (title/institution/years, Edit/Remove) that open into the existing editable fieldset (kind, title, institution, start/end year, description, reorder, remove, "done editing"); an entry with a live validation error force-opens regardless of its card state. New entries still open already-editable, as before. Specialties and gender are unchanged and kept. No photo field, no directory-listing toggle, no reviews panel and no live handle-availability check were added, per `brief.md` §12 items 16–17 and §8 item 7. New copy (`previewPublicPage`, `edit`, `doneEditing`) is marked DRAFT in both `messages/ar.json` and `messages/en.json`.

`ProfileEditor` now takes a `professionalId` prop (the signed-in account id, from `requireProfessionalArea`), used only to build the preview link when no handle is set yet; no other signature changed.

Two pre-existing assertions in `tests/e2e/professional-profile.spec.ts` were updated to match the new layout, with the owner's explicit sign-off before either was touched:
- `T015 Save feedback`: replaced `expect(scrollY).toBeGreaterThan(300)` (true only because Save sat at the bottom of the long form) with `expect(scrollY).toBeLessThan(10)`, since Save and its status now sit in the header and need no scroll to reach, at 360px and 768px, in both locales. The existing `toBeInViewport({ratio:1})` checks on the status message, the save button and the "go to error" link, and the Shift+Tab-to-link-then-Enter-focuses-the-field keyboard path, are unchanged and still pass.
- `US1 profile save/reopen/public`: after `page.reload()`, the saved career entry now reopens as a read-only card, so the test clicks its new "Edit" button before reading the title/end-year fields. Nothing else in that test changed.

No other existing assertion changed. No test guard was weakened or removed.

Exact commands, in order:

```powershell
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js src/components/professional/ProfileEditor.tsx "src/app/[locale]/(professional)/pro/profile/page.tsx" tests/e2e/professional-profile.spec.ts
node scripts/check-translations.mjs
node scripts/check-tokens.mjs
node scripts/check-logical-props.mjs
node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/unit/professional/profile.test.ts
$env:SAKINAH_TEST_RUN_LOCAL_POSITIVE='1'
node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/unit/professional/profile.test.ts
node scripts/run-e2e.mjs tests/e2e/professional-profile.spec.ts --project=chromium --workers=1
```

- Typecheck, targeted ESLint, translations, design-tokens and logical-properties checks: **passed**, exit code 0 each.
- Unit `tests/unit/professional/profile.test.ts`: first run (without the local-positive guard) **15 passed, 0 failed, 4 skipped** (the guarded persisted-profile describe block); with `SAKINAH_TEST_RUN_LOCAL_POSITIVE=1` and `.env.local` loaded, the same file is **19 passed, 0 failed, 0 skipped**.
- Chromium `tests/e2e/professional-profile.spec.ts --project=chromium --workers=1`: **11 passed, 0 failed, 0 skipped** (1.6 minutes), covering both locales at 360/768/1280, the stale-save/historical-redirect/hidden-link test, and the updated feedback-placement assertions.
- Screenshots captured for Arabic and English at 360, 768 and 1280: full-page editor/public-profile captures under `test-results/professional-profile-US1-*-chromium/{editor,public}-<locale>-<width>.png`, plus the existing 360/768-only save/validation-feedback captures under `.test-runs/<run-id>/review/feedback-{success,validation}-<locale>-<width>.png` (1280 is excluded from that second test by its own existing viewport filter).
- No full `npm run check`, no Firefox/WebKit run, as required for a targeted stage check.
- Database work used only the guarded loopback `sakinah_test` on port 5433 with disposable per-run schemas; cleanup reported complete for both the unit and Chromium runs. `.env.local` was not edited or printed. No production database/storage access, deployment, migration or release-flag change occurred.

This does not reopen Stage 1C, start T027 or any Phase 2 task. The two owner decisions recorded alongside this (profile photo deferred to its own later work; directory-listing toggle not approved now) and the sidebar/bottom-bar existence finding are documentation only, in `brief.md` §12 items 16–17 and in this file's companion `tasks.md` note — no task was added, removed or marked complete by them.

## Stage 1C final split-run gate - 2027-01-01 - PASSED

This is the current disposition and supersedes the historical failed-gate/no-commit statements below. The owner identified the combined-run mailbox conflict and explicitly authorised two separate Chromium invocations without any code/test changes, retaining the existing 254/254 unit result. Both invocations passed with zero failed and zero skipped tests. T026 is complete. The owner authorises one Stage 1C commit and a normal push to origin master, then STOP; T027 and every Phase 2 task remain unchecked and unauthorised. This does not grant owner visual acceptance, Phase 1 acceptance, release approval, deployment or booking enablement.

No code, test, migration, guard or configuration changed after the successful 254-test run. The 24 non-Markdown changed/new files have their latest write before that unit run; their combined SHA-256 before/after these browser runs is identical: `07a693ef665066b6442be2ab8c17123876dbb7a413f2dd8862efbc635a3f59fa`. Only this evidence file and tasks.md are updated in this final follow-up.

The previous four-file invocation shared one run mailbox. booking-auth.spec.ts legitimately created 12 confirmation-message JSON files, while booking.spec.ts:194 asserted the entire mailbox was empty in afterAll. That hook failure was reported against the last booking case even though its locale/stale-selection assertions passed. The owner required separate invocations, each receiving a fresh schema pair and mailbox through the unchanged runner. No assertion was removed or weakened and no mailbox was manually cleared to satisfy a test.

Exact final commands, in order:

```powershell
npm run test:e2e -- --project=chromium --workers=1 tests/e2e/booking.spec.ts
npm run test:e2e -- --project=chromium --workers=1 tests/e2e/booking-settings.spec.ts tests/e2e/booking-auth.spec.ts tests/e2e/professional-profile.spec.ts
```

Both commands used the existing output-only provider-reference redaction from earlier runs; exit status was preserved. The commands above reproduce their test selection exactly.

| Verification | Passed | Failed | Skipped | Run / elapsed |
| --- | ---: | ---: | ---: | --- |
| Previously executed exact 12-file unit command below; retained by owner instruction | 254 | 0 | 0 | 39.34 seconds; no code changes since |
| Standalone booking.spec.ts, including empty-mailbox afterAll | 9 | 0 | 0 | fa2e4ea5bf1d4513 / 2.6 minutes |
| Settings, booking authentication and professional profile | 36 | 0 | 0 | 1a9eb6b5cec74026 / 10.0 minutes |

Cleanup receipts: [standalone booking](../../.test-runs/fa2e4ea5bf1d4513.jsonl) and [three-file run](../../.test-runs/1a9eb6b5cec74026.jsonl). Both report cleanup complete, exact disposable schema pair and mailbox removed, guarded loopback sakinah_test / 5433 and zero storage objects. The first removed 1 synthetic provider account and 1 local stand-in; the second removed 15 of each. No real database/Supabase migration, deployment or release-flag change occurred. Existing TypeScript and targeted ESLint passes remain applicable; no full npm run check, Firefox or WebKit run was performed, as required for this stage.

The two original parallel-run failures remain reported historically: new tablet feedback clipped Save (corrected in the prior implementation), and an existing guest-navigation assertion timed out after five seconds with its server action pending under parallel development-server load. Unchanged assertions now pass in the required serial runs; the original timing explanation is not a newly established root cause.

Commit scope is exactly the following 32 Stage 1C paths, including the two requested test-only repair files added to the original 30-path stage scope. The earlier changes to shared fixtures belong to this stage. Review the staged diff and whitespace before committing. No .env.local, secret, test output, phase2.md, frozen reference or unrelated work is included. Use only the owner-approved command-scoped safe.directory exception for the exact repository path, with no force-push or history rewrite. Commit message: `feat: complete Slice 006 Stage 1C booking settings and payment evidence`. The resulting full commit hash and verified push/remote match are reported after Git completes; they cannot be embedded in their own commit.

```text
drizzle/0015_settings_payment_evidence.sql
drizzle/meta/_journal.json
messages/ar.json
messages/en.json
specs/006-settings-booking-journey/contracts/booking-journey.md
specs/006-settings-booking-journey/contracts/notifications.md
specs/006-settings-booking-journey/contracts/settings.md
specs/006-settings-booking-journey/data-model.md
specs/006-settings-booking-journey/implementation-evidence.md
specs/006-settings-booking-journey/source-alignment.md
specs/006-settings-booking-journey/spec.md
specs/006-settings-booking-journey/tasks.md
src/app/[locale]/(professional)/pro/settings/page.tsx
src/components/booking/ReservationForm.tsx
src/components/professional/SettingsEditor.tsx
src/lib/booking/repo.ts
src/lib/booking/terms.ts
src/lib/db/schema.ts
src/lib/professional/actions.ts
src/lib/professional/settings.ts
src/lib/validation/rules/booking-settings.ts
tests/e2e/booking-settings.spec.ts
tests/e2e/support/fresh-pro.ts
tests/unit/booking/compatibility.test.ts
tests/unit/booking/fixtures.ts
tests/unit/booking/harness.test.ts
tests/unit/booking/harness.ts
tests/unit/booking/payment-snapshot.test.ts
tests/unit/booking/races.test.ts
tests/unit/booking/schema.test.ts
tests/unit/professional/compatibility.test.ts
tests/unit/professional/settings.test.ts
```

Remaining unverified items belong to later authorised work: the six actual owner visual decisions, final bilingual copy/legal/privacy/retention gates, Phase 1 acceptance T027, Phase 2 payment/receipt/dispute/refund presentation and real migration application/release. These are not claimed completed by the technical Stage 1C gate or commit. **STOP after commit/push verification and wait for the owner.**

## Stage 1C test-only repair and complete rerun - 2027-01-01 - browser gate FAILED

This is the current disposition, superseding the earlier failed-unit gate below. The owner authorised fixing exactly the four unit failures in test code, then the same complete unit/browser sequence. Commit/push requires zero failures and zero skipped tests. That condition was not met. T026 remains unchecked; no commit or push, T027 or Phase 2 work.

The repair changes only three test-code files: `tests/unit/booking/harness.test.ts` now expects migration 15 in both exact migration lists; `tests/unit/booking/fixtures.ts` accepts an explicit historical-fixture option that omits payment-column writes before migration 15; and the two pre-profile migration fixtures in `tests/unit/professional/compatibility.test.ts` use that option. Normal fixtures still set a valid payment destination. Every assertion is retained, including the original collision SQLSTATE 23505 assertion, which now passes. No migration, production code or test guard was changed by this repair; no test was deleted, weakened or newly skipped.

Executed the exact 12-file unit command and conditional four-file Chromium command recorded immediately below, in one PowerShell invocation with `SAKINAH_TEST_RUN_LOCAL_POSITIVE=1`. All required tests ran:

- Unit: **254 passed / 0 failed / 0 skipped**, all 12 files passed, 39.34 seconds. Includes both account-attachment schema cases and existing continuation integration, all six T026 files, professional profile/handles/compatibility and booking harness/test-target checks.
- Chromium: **44 passed / 1 failed / 0 skipped**, 45 cases across all four requested files with `--workers=1`, 11.0 minutes. Run `ec1011c9528a4955`.
- Failure is the `tests/e2e/booking.spec.ts:194` afterAll assertion, reported against that file's last case (locale/type refresh and stale selection at line 166). The hook assumes the whole run mailbox has no JSON messages. The combined invocation runs booking-auth first and shares one mailbox; its signup/resend tests generate confirmation mail. The hook finds 12 JSON messages rather than an empty array. This is a shared-mailbox assertion conflict in the combined run, not a failure of the last case's locale/stale-selection assertions. No mailbox deletion, assertion weakening, isolation change or retry was attempted after failure.
- TypeScript `node node_modules/typescript/bin/tsc --noEmit --incremental false` passed. Targeted ESLint `node node_modules/eslint/bin/eslint.js tests/unit/booking/fixtures.ts tests/unit/booking/harness.test.ts tests/unit/professional/compatibility.test.ts` passed.
- [Cleanup receipt](../../.test-runs/ec1011c9528a4955.jsonl): complete, loopback test database `sakinah_test` / 5433, exact schema pair removed, mailbox removed, 16 synthetic provider accounts and 16 local stand-ins removed, zero storage objects. No real Supabase migration or real database access occurred.

The index remains empty. No commit/message/hash was created and no push was attempted. HEAD and cached origin/master remain `604e54c1facd2986ff04b4281a81ab44a0a77075`; live `git -c safe.directory='C:/sakinah/sakinah handoff' ls-remote origin refs/heads/master` also matched that hash before the browser run completed. No global/system Git configuration was changed. All stage changes remain unstaged; secrets, .env.local, phase2.md and test outputs are excluded. **STOP for owner review of the failed browser gate.**

## Stage 1C final owner-requested gate - 2027-01-01 - FAILED; no commit or push

This record supersedes earlier Stage 1C completion/no-commit dispositions. The owner now authorises commit and push to origin master only after all requested checks pass, with only the exact command-scoped Git safe.directory exception. The final gate failed; stop without committing, pushing, fixing unrelated tests, starting T027 or starting Phase 2.

Before the run, added the missing one-way client attachment guard to the new uncommitted migration 0015 and updated only its reviewed digest. NULL-to-account attachment and identical retries remain allowed; reassignment and clearing are refused. Two schema cases verify full-row preservation. Historical migrations/digests are unchanged. Corrected data-model.md and T033/T057: a client refund-report dispute has an empty recording staff actor and is attributed to the client response; staff-recorded support disputes require that actor.

The single requested sequence used SAKINAH_TEST_RUN_LOCAL_POSITIVE=1 and the following unit command, followed conditionally by the browser command only on unit exit zero:

```powershell
$env:SAKINAH_TEST_RUN_LOCAL_POSITIVE='1'
node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/unit/professional/settings.test.ts tests/unit/booking/payment-snapshot.test.ts tests/unit/booking/races.test.ts tests/unit/booking/terms.test.ts tests/unit/booking/schema.test.ts tests/unit/booking/compatibility.test.ts tests/unit/booking/continuation.test.ts tests/unit/professional/profile.test.ts tests/unit/professional/handles.test.ts tests/unit/professional/compatibility.test.ts tests/unit/booking/harness.test.ts tests/unit/booking/test-target.test.ts
# Only if the unit run succeeds:
npm run test:e2e -- --project=chromium --workers=1 tests/e2e/booking-settings.spec.ts tests/e2e/booking.spec.ts tests/e2e/booking-auth.spec.ts tests/e2e/professional-profile.spec.ts
```

Unit result: **250 passed / 4 failed / 0 skipped**, 254 tests in 12 files (10 passed, 2 failed), 44.97 seconds. All six T026 files, continuation attachment coverage, profile, handles and test-target passed. Chromium was **not run** because the unit gate failed. No repeat or unrelated fix was attempted.

- booking/harness.test.ts:25 and :166 expect migration indices ending at 14; the Stage 1C manifest correctly includes 15. Both assertions fail.
- professional/compatibility.test.ts:18 and :39 run reservationFixture before migration 14. Its Stage 1C insert now includes instapay_address, which does not exist until migration 15. Both fail with SQLSTATE 42703; the collision case never reaches the expected 23505 collision. The harness diagnostic retains the preceding migration/statement label because this failure happens in the fixture callback, not that SQL statement.

Earlier parallel browser failures (run 1aaa231acb3f47f4): the new tablet Settings feedback left Save partly outside the viewport; the earlier Stage 1C implementation already added scroll spacing and subsequently passed its focused cells. The existing guest reservation URL assertion reached its five-second timeout with the server action pending under parallel dev-server load. The earlier serial run passed unchanged assertions; load sensitivity is the recorded explanation, not a newly proven root cause. No unrelated browser behavior was changed during this follow-up. Current final four-file Chromium behavior remains unverified.

Diff whitespace check passed; index remains empty. No .env.local, secret, test output, phase2.md or frozen reference is staged. Only synthetic isolated test schemas were used; no real database was accessed. Local HEAD and the cached origin/master ref both remain 604e54c1facd2986ff04b4281a81ab44a0a77075. The live remote was not queried in this failed-gate follow-up. No commit/hash/message was created; no push occurred. **STOP for owner review.**


## Stage 1C completed locally — 2027-01-01 — STOP for owner review

**T016–T026 are complete with the evidence below. No commit or push. T027 and every Phase 2 task remain unchecked.** This is technical completion, not owner visual acceptance, Phase 1 acceptance or release approval. The earlier blocked attempt below is historical and is superseded by the owner's resume instruction and the successful approved commands recorded here.

The owner reported that the original schema test passed 15/15 in a normal PowerShell terminal and authorised resumption, with a separate approval request for each command requiring localhost:5433 access. Each database unit/Chromium invocation below requested command-specific approval; no reusable approval prefix or permanent sandbox change was made. Resumed from HEAD `604e54c` with exactly the eight previously documented Markdown files modified and an empty index. Final HEAD/branch remain `604e54c` / `master`; all 30 changed/new paths remain unstaged.

Applied [.claude/skills/speckit-implement/SKILL.md](../../.claude/skills/speckit-implement/SKILL.md) with the T016–T026 filter. Existing prerequisite selection remains this feature. The checklist remains read-only at 16 total / 14 checked / 2 documented owner-required technical-detail exceptions (CHK001/CHK016). No extension file/hooks exist. Reviewed the existing lock, reserve/offer/replay, profile-authority, schema, fixture and control integration points and installed Next server-action/data-security/client-boundary guidance. No new product decision was required.

### Implemented behavior and task evidence

| Tasks | Delivered and verified |
| --- | --- |
| T016/T018 | Shared Settings draft/readiness/payment validation, whole-EGP form parsing to integer piastres, exact authored policy/fallback, inclusive price/hold/policy bounds, no invented values, B09 slash/URL/whitespace/invisible/exact-suffix cases and long/punctuation prefix acceptance, B10 existing phone normalisation. Malformed nonblank input refuses the whole save. Tests in professional/settings.test.ts and booking/payment-snapshot.test.ts. |
| T017 | New migration `0015_settings_payment_evidence.sql`, journal entry, Drizzle fields and matching reviewed harness manifest/hash/trigger registration. Added nullable destinations and nullable legacy payment instructions; no backfill. New accepted-evidence trigger protects identity, contacts/notes, accepted price/policy/floor/consent/versions, session/duration/notice/original clocks and payment snapshot. Lifecycle fields and client attachment remain mutable; existing active-slot constraint and terminal column-specific SET NULL behavior remain authoritative. Schema tests exercise protected updates and allowed lifecycle changes. |
| T019 | Owner-approved-only Settings read/save under the existing professional parent lock; authority/version rechecked after waiting. Atomic prices/policies/hold/opt-in/revision save. Payment-only saves change editor version only. Identical retries/no-ops do not increment either revision; stale changed input refuses. Injected protected fields and post-write failure leave all prior data/evidence intact. |
| T020 | Existing service boundary uses the updated locked reservation repository and shared rules: complete prerequisites before hold; current valid methods snapshotted atomically; fresh independent acceptances after changed terms; no payment-only reacceptance; exact replay returns the original booking/evidence even after Settings/cutoff changes. Reference collision retries the whole transaction; snapshot-insert failure rolls back booking/slot/attempt together. Valid synthetic payment added to both requested fixture files. |
| T021/T022 | Persisted bilingual Settings page/editor using existing tokens/controls, draft/readiness/error/stale/reload/uncertain-response states, inline errors and keyboard focus link. Feedback/Save remain visible above fixed navigation; no global joining-link field. Existing reservation form clears both acceptances on incomplete-settings refusal and retains inherited changed-offer behavior. 32 matching new translation leaves per language, labelled DRAFT; policies stay authored. Existing hydration helper plus POST fallback prevent pre-script form submission into a URL. |
| T023 | 61 real PostgreSQL race cases in the targeted race file, including inherited reservation/availability coverage and new Settings cases. Distinct backend PIDs and observed blocking prove two independent connections. Both settings/reserve lock orders, complete/payment/mixed/incomplete/malformed saves, commit/rollback, post-wait authoritative clock, both Settings/availability orders, competing reservations/replays and original evidence/hold pairing verified. |
| T024 | Synthetic legacy awaiting/review/rejected/confirmed/cancelled/expired rows retain null/unknown instructions with no live-settings fallback/backfill; terminal slot deletion and active/FK protections preserved. Newly confirmed snapshot/time/link survive Settings edits, availability refusal and visibility loss. Existing targeted schema tests retain billing/availability confirmed protection. No real legacy inventory. |
| T025 | Six Arabic/English × 360/768/1280 Settings save/reopen/error/draft cells and six payment-only/changed-price-policy/incomplete no-hold reservation cells, plus stale editor and no-script cases. Payment-page/copy-control assertions remain dependent on T043; this stage proves stored snapshots, not an implemented Phase 2 payment page. |
| T026 | Final six unit files: 157/157 passed, zero skipped. Full two-file Chromium run: 22/22 passed; subsequent focused 7/7 and final 6/6 passed after the last startup/feedback refinements. 23 distinct browser cases verified across these runs, not a claim that 35 are distinct. Final TypeScript, changed-code ESLint, translation parity and diff whitespace checks passed. Captures and actual run boundaries below. |

### Exact test commands and outcomes

All unit commands used the existing guarded local database when enabled; no database fallback, test-guard change or PGlite. Every harness cleanup completed. Browser runs used the existing isolated runner/server at localhost:3005, loopback 5433 / `sakinah_test`, disposable app/auth schemas, synthetic test-provider accounts and `dev-file` mail; zero storage objects. No real Supabase project, production database/storage, deployment, booking enablement or `db:migrate` operation.

The initial test-first probe was intentionally offline:

```powershell
node node_modules/vitest/vitest.mjs run tests/unit/professional/settings.test.ts -t 'T016 exposes'
```

Result: expected **1 failed / 43 filtered**, proving the shared validator was absent before implementation; this temporary export-presence probe was subsequently removed in favour of behavioral assertions. The remaining database/race cases were completed alongside implementation, rather than each receiving a separately executed red run. This is a test-order deviation, not an assertion that every new case was run red.

The six-file unit command was run initially and again on the final shared validation/evidence code:

```powershell
$env:SAKINAH_TEST_RUN_LOCAL_POSITIVE='1'
node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/unit/professional/settings.test.ts tests/unit/booking/payment-snapshot.test.ts tests/unit/booking/races.test.ts tests/unit/booking/terms.test.ts tests/unit/booking/schema.test.ts tests/unit/booking/compatibility.test.ts
```

- Initial: **145 passed / 6 failed / 0 skipped**. Failures identified order-sensitive no-op comparison, changed active-slot refusal diagnostic, and four expected synthetic rollback exceptions not yet caught by the new race tests. Fixed the comparison, retained the existing active-slot constraint as the SET NULL refusal authority, and explicitly caught only the expected injected rollback in the tests. No production guard was relaxed.
- Final: **157 passed / 0 failed / 0 skipped**, six files, **81.53 seconds**. Added coverage since the initial run includes form/whitespace boundaries, invisible suffix/prefix edge cases, caller-injected instruction refusal, snapshot rollback, both availability lock orders and new confirmed compatibility checks.

Focused approved unit reruns between those two full targeted runs:

```powershell
$env:SAKINAH_TEST_RUN_LOCAL_POSITIVE='1'
node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/unit/professional/settings.test.ts tests/unit/booking/schema.test.ts tests/unit/booking/races.test.ts
$env:SAKINAH_TEST_RUN_LOCAL_POSITIVE='1'
node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/unit/professional/settings.test.ts tests/unit/booking/payment-snapshot.test.ts tests/unit/booking/races.test.ts tests/unit/booking/compatibility.test.ts
```

Results respectively: **126/126 passed**, zero skipped, 48.96 seconds; **124/124 passed**, zero skipped, 83.43 seconds. These repeat checks are not additional distinct acceptance cases.

Browser commands, in order:

```powershell
npm run test:e2e -- --project=chromium tests/e2e/booking-settings.spec.ts tests/e2e/booking.spec.ts
npm run test:e2e -- --project=chromium --workers=1 tests/e2e/booking-settings.spec.ts tests/e2e/booking.spec.ts
npm run test:e2e -- --project=chromium --workers=1 tests/e2e/booking-settings.spec.ts --grep 'Settings save/reopen/errors/draft|US2 no-script' 2>&1 | ForEach-Object { "$_" -replace 'providerProjectRef=[a-z0-9]+', 'providerProjectRef=[redacted]' }
exit $LASTEXITCODE
# The final focused run was a separate PowerShell invocation:
npm run test:e2e -- --project=chromium --workers=1 tests/e2e/booking-settings.spec.ts --grep 'Settings save/reopen/errors/draft' 2>&1 | ForEach-Object { "$_" -replace 'providerProjectRef=[a-z0-9]+', 'providerProjectRef=[redacted]' }
exit $LASTEXITCODE
```

| Run | Actual result / disposition | Cleanup receipt |
| --- | --- | --- |
| `1aaa231acb3f47f4` | **1 passed, 2 failed, 14 did not run**, 1.8 min. New tablet feedback clipped Save by a fraction of a pixel; existing guest reservation URL wait ended after 5 seconds while its Action was still pending. Added feedback scroll spacing and used one worker for subsequent runs. Existing booking assertions were unchanged. | [receipt](../../.test-runs/1aaa231acb3f47f4.jsonl): complete, 1 synthetic provider account/local stand-in removed, zero objects, exact schema pair/mailbox removed. |
| `e58b882bfde34f69` | **22/22 passed**, zero skipped, 9.0 min: complete two-file run with expanded six-cell reservation coverage. Includes all 9 existing booking tests, including the signed-in six-cell loop, contact/notes/terms/retry and stale-selection cases. | [receipt](../../.test-runs/e58b882bfde34f69.jsonl): complete, 2 provider accounts/local stand-ins removed, zero objects, exact pair/mailbox removed. |
| `aa1cd2d8475c4ae3` | **7/7 selected passed**, 2.7 min, after hydration/POST safeguard and final exact-format validation. Six editor cells plus new no-script check. Other already-passing cases were excluded by the explicit filter. Earlier screenshot-induced caret-style hydration warnings were addressed by waiting for the existing hydration safeguard. | [receipt](../../.test-runs/aa1cd2d8475c4ae3.jsonl): complete, 1 account/stand-in removed, zero objects, exact pair/mailbox removed. |
| `277029a83d714fc1` | **6/6 selected passed**, 2.7 min, final editor/error/draft cells after extra fixed-navigation scroll space and screenshot-before-focus ordering. Save is entirely in viewport, and hit tests at its center and four edge midpoints show no overlay. No manual scrolling/focus/reload occurs between validation feedback and the error capture. The subsequent keyboard link still focuses the invalid field with its associated inline error. | [receipt](../../.test-runs/277029a83d714fc1.jsonl): complete, 1 account/stand-in removed, zero objects, exact pair/mailbox removed. |

The successful serialized run reproduced every existing booking case with unchanged assertions and booking behavior. The initial Action-pending timeout was not reproduced. Targeted failures were localised to the new implementation/tests and development-server timing; no earlier-stage behavior regression remained. **No full `npm run check`, Firefox or WebKit run.** The final six-cell CSS/capture refinement did not change shared rules; the 157-case unit result remains the final shared-rule verification.

### Static verification and scope review

```powershell
node node_modules/typescript/bin/tsc --noEmit --incremental false
node node_modules/eslint/bin/eslint.js src/lib/validation/rules/booking-settings.ts src/lib/professional/settings.ts src/lib/professional/actions.ts src/lib/booking/repo.ts src/lib/booking/terms.ts src/lib/db/schema.ts src/components/professional/SettingsEditor.tsx src/components/booking/ReservationForm.tsx 'src/app/[locale]/(professional)/pro/settings/page.tsx' tests/unit/professional/settings.test.ts tests/unit/booking/payment-snapshot.test.ts tests/unit/booking/compatibility.test.ts tests/unit/booking/races.test.ts tests/unit/booking/schema.test.ts tests/unit/booking/fixtures.ts tests/unit/booking/harness.ts tests/e2e/booking-settings.spec.ts tests/e2e/support/fresh-pro.ts
git -c safe.directory='C:/sakinah/sakinah handoff' -c core.safecrlf=false diff --check
git -c safe.directory='C:/sakinah/sakinah handoff' diff --cached --stat
git -c safe.directory='C:/sakinah/sakinah handoff' rev-parse --short HEAD
```

Final TypeScript and changed-code ESLint: **passed**, exit 0. The first TypeScript check found one possibly-undefined form union member in a new test; the explicit narrowing was fixed before passing reruns. Diff whitespace passed; index empty and HEAD unchanged. Final document audit confirms only T016–T026 were newly checked and all 29 current evidence links resolve. The offline schema manifest checks confirm every old migration digest is unchanged. No diff in `brief.md`, `commission.md`, `src/lib/db/test-target.ts`, frozen references or release flags; `.env.local` was not edited. No permanent Git/sandbox configuration change, commit or push.

The exact additional offline translation check was:

```powershell
@'
const fs=require('node:fs');
const ar=JSON.parse(fs.readFileSync('messages/ar.json','utf8')).settingsEditor;
const en=JSON.parse(fs.readFileSync('messages/en.json','utf8')).settingsEditor;
const flat=(value,prefix='')=>Object.entries(value).flatMap(([key,v])=>typeof v==='object'?flat(v,prefix+key+'.'):[[prefix+key,v]]);
const a=flat(ar),e=flat(en);
if(JSON.stringify(a.map(([k])=>k).sort())!==JSON.stringify(e.map(([k])=>k).sort())) throw new Error('Settings translation key mismatch');
if([...a,...e].some(([,v])=>!v.trim()||/[\u0660-\u0669\u06f0-\u06f9]/.test(v)))throw new Error('Settings translation empty value or non-Western digit');
console.log(`Settings translation keys matched: ${a.length}; nonempty text and Western digits verified.`);
'@ | node
```

Result: **passed**, 32 matching nonempty leaves per language, Western digits. All new copy remains DRAFT; this check is not content/legal approval.

### Changed files (30)

```text
drizzle/0015_settings_payment_evidence.sql
drizzle/meta/_journal.json
messages/ar.json
messages/en.json
specs/006-settings-booking-journey/contracts/booking-journey.md
specs/006-settings-booking-journey/contracts/notifications.md
specs/006-settings-booking-journey/contracts/settings.md
specs/006-settings-booking-journey/data-model.md
specs/006-settings-booking-journey/implementation-evidence.md
specs/006-settings-booking-journey/source-alignment.md
specs/006-settings-booking-journey/spec.md
specs/006-settings-booking-journey/tasks.md
src/app/[locale]/(professional)/pro/settings/page.tsx
src/components/booking/ReservationForm.tsx
src/components/professional/SettingsEditor.tsx
src/lib/booking/repo.ts
src/lib/booking/terms.ts
src/lib/db/schema.ts
src/lib/professional/actions.ts
src/lib/professional/settings.ts
src/lib/validation/rules/booking-settings.ts
tests/e2e/booking-settings.spec.ts
tests/e2e/support/fresh-pro.ts
tests/unit/booking/compatibility.test.ts
tests/unit/booking/fixtures.ts
tests/unit/booking/harness.ts
tests/unit/booking/payment-snapshot.test.ts
tests/unit/booking/races.test.ts
tests/unit/booking/schema.test.ts
tests/unit/professional/settings.test.ts
```

### Owner review captures — all decisions PENDING

Final Settings captures are retained under `277029a83d714fc1`; reservation captures are from the complete successful `e58b882bfde34f69` run. These contain synthetic data only. Automated checks cover labels, keyboard focus, errors, axe, Western digits and no horizontal overflow. Agent inspection of Arabic mobile/tablet and English desktop captures supports review but grants no owner visual acceptance.

| Locale / width | Saved Settings | Validation before focus | Incomplete draft | Reservation refusal / saved-policy fallback | Owner decision |
| --- | --- | --- | --- | --- | --- |
| Arabic / 360 | [saved](../../.test-runs/277029a83d714fc1/review/settings-ar-360.png) | [error](../../.test-runs/277029a83d714fc1/review/settings-error-ar-360.png) | [draft](../../.test-runs/277029a83d714fc1/review/settings-draft-ar-360.png) | [reservation](../../.test-runs/e58b882bfde34f69/review/settings-reservation-ar-360.png) | Pending |
| Arabic / 768 | [saved](../../.test-runs/277029a83d714fc1/review/settings-ar-768.png) | [error](../../.test-runs/277029a83d714fc1/review/settings-error-ar-768.png) | [draft](../../.test-runs/277029a83d714fc1/review/settings-draft-ar-768.png) | [reservation](../../.test-runs/e58b882bfde34f69/review/settings-reservation-ar-768.png) | Pending |
| Arabic / 1280 | [saved](../../.test-runs/277029a83d714fc1/review/settings-ar-1280.png) | [error](../../.test-runs/277029a83d714fc1/review/settings-error-ar-1280.png) | [draft](../../.test-runs/277029a83d714fc1/review/settings-draft-ar-1280.png) | [reservation](../../.test-runs/e58b882bfde34f69/review/settings-reservation-ar-1280.png) | Pending |
| English / 360 | [saved](../../.test-runs/277029a83d714fc1/review/settings-en-360.png) | [error](../../.test-runs/277029a83d714fc1/review/settings-error-en-360.png) | [draft](../../.test-runs/277029a83d714fc1/review/settings-draft-en-360.png) | [reservation](../../.test-runs/e58b882bfde34f69/review/settings-reservation-en-360.png) | Pending |
| English / 768 | [saved](../../.test-runs/277029a83d714fc1/review/settings-en-768.png) | [error](../../.test-runs/277029a83d714fc1/review/settings-error-en-768.png) | [draft](../../.test-runs/277029a83d714fc1/review/settings-draft-en-768.png) | [reservation](../../.test-runs/e58b882bfde34f69/review/settings-reservation-en-768.png) | Pending |
| English / 1280 | [saved](../../.test-runs/277029a83d714fc1/review/settings-en-1280.png) | [error](../../.test-runs/277029a83d714fc1/review/settings-error-en-1280.png) | [draft](../../.test-runs/277029a83d714fc1/review/settings-draft-en-1280.png) | [reservation](../../.test-runs/e58b882bfde34f69/review/settings-reservation-en-1280.png) | Pending |

**Hand review:** inspect these six rows for Arabic/English wording, layout, readable digits, authored policy line breaks/fallback, clear incomplete-setup wording and readable error/Save controls above navigation. The synthetic accounts/server have been cleaned up; the images are the retained review material, not a persistent demo. No manual database operation or secret sharing is needed.

**Deviations/limits:** the first existing schema file was run early in the previous attempt as a readiness check, and only the shared-validator absence had an explicit red execution before implementation. `src/lib/booking/service.ts` needed no edit: its existing authority/release/error boundary already delegates to the locked repository; adding another rule there would duplicate the shared validation. Later focused reruns followed actual corrections/refinements rather than repeating broad suites. The owner explicitly overrides stage commits for this turn, so no commit. B35/B36 and the related Phase 2 task corrections remain documentation only; `brief.md` reconciliation belongs to T030. Phase 2 payment/status/receipt/dispute/refund UI, real migration application, final content/legal/privacy/retention review and release are not claimed verified or performed. No booking/consent release flag changed. **STOP here for owner review; do not start T027 or Phase 2.**

## Historical Stage 1C attempt — 2027-01-01 — BLOCKED before application changes

The current owner instruction authorises document corrections followed by `/speckit-implement` for T016–T026 only, with no commit/push. It explicitly requires stopping if a test cannot run and forbids widening sandbox permissions. **No Stage 1C task is marked complete. T016–T026, T027 and all Phase 2 tasks remain unchecked.**

Baseline verified before edits: `master`, HEAD `604e54c`, empty index and clean working tree. Initial plain Git commands were refused by Git's different-owner check; repeated read-only checks with command-local `-c safe.directory='C:/sakinah/sakinah handoff'` succeeded. No global Git setting changed.

### Document work completed (Step 1)

Updated only `spec.md`, `data-model.md`, `contracts/settings.md`, `contracts/booking-journey.md`, `contracts/notifications.md`, `tasks.md` and `source-alignment.md` in this feature. This evidence file is the separately requested Step 2 record.

- Recorded owner decisions B35/B36 dated 2027-01-01, integrated FR-010/SC-007 and US5 scenarios, staff-recorded dispute storage/action/tests (T033/T057/T052), accepted-receipt prerequisite (including later rejection) and no-receipt support routing (T056/T052), and rejected-expiry mandatory full refund (T063).
- Recorded B09 refusal of any `/`, including scheme-free values; preserved other format-only rules and existing B16/B17 authority limits.
- Corrected the nonexistent booking immutability-trigger assumption: T017 must create a trigger protecting accepted evidence including `payment_instructions_snapshot`, preserving lifecycle updates and terminal-slot deletion; verification belongs in `tests/unit/booking/schema.test.ts`.
- Added T020's synthetic valid-payment fixture requirement for `tests/unit/booking/fixtures.ts` and `tests/e2e/support/fresh-pro.ts`. Those fixture files have not been edited.
- Recorded the current limited execution authority and no-commit instruction. `brief.md` remains unchanged; T030 retains the pending live-source reconciliation. No Phase 2 implementation occurred.

### Workflow and commands

Applied [.claude/skills/speckit-implement/SKILL.md](../../.claude/skills/speckit-implement/SKILL.md) with the owner's Stage 1C filter and stop conditions. The read-only requirements checklist remains **16 total / 14 checked / 2 unchecked**, with the previously documented owner-required CHK001/CHK016 technical-detail exceptions preserved. `.specify/extensions.yml` is absent; no before/after hooks apply. Existing Node/ESLint ignores were inspected without edits. Installed Next server-action/data-security guidance was consulted before the attempted test; no application code was written.

```powershell
git -c safe.directory='C:/sakinah/sakinah handoff' branch --show-current
git -c safe.directory='C:/sakinah/sakinah handoff' rev-parse --short HEAD
git -c safe.directory='C:/sakinah/sakinah handoff' status --porcelain=v1
git -c safe.directory='C:/sakinah/sakinah handoff' diff --cached --stat
.specify/scripts/powershell/check-prerequisites.ps1 -Json -RequireTasks -IncludeTasks
powershell -NoProfile -ExecutionPolicy Bypass -File .specify/scripts/powershell/check-prerequisites.ps1 -Json -RequireTasks -IncludeTasks
$env:SAKINAH_TEST_RUN_LOCAL_POSITIVE='1'
node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/unit/booking/schema.test.ts
git -c safe.directory='C:/sakinah/sakinah handoff' diff --check
```

| Check | Actual result |
| --- | --- |
| Baseline Git checks | Passed: expected branch/HEAD, clean index/tree before edits. |
| Direct prerequisite script invocation | Blocked by PowerShell signing policy: `PSSecurityException`, `UnauthorizedAccess`; script is not digitally signed. |
| Prerequisite script in child PowerShell with process-only execution policy | Passed, exit 0: selected this feature's absolute directory; available research/data-model/contracts/quickstart/tasks. No sandbox escalation or persistent policy change. |
| Initial targeted schema verification (one existing T026 file) | **Failed suite setup**, exit 1: **6 passed, 9 skipped, 15 total**. Database identity check failed before local database cases could execute; this is not evidence of an application regression. |
| Other five T026 unit files and both Chromium files | **Not run** after the required stop. No six-cell captures produced. |
| Diff whitespace check | Passed before the test and after recording the blocked attempt (exit 0). Final status shows only the eight documented Markdown files modified, an empty index and unchanged HEAD `604e54c`. |
| Full check, Firefox/WebKit, deployment, migrations against a real project, booking enablement | Not run. |

Exact sanitized test error:

```text
FAIL tests/unit/booking/schema.test.ts > T020 local PostgreSQL schema invariants
Error: Test harness setup failed: phase=identity check; SQLSTATE=none; message=database operation failed; detail=omitted
at createBookingHarness (tests/unit/booking/harness.ts:258:11)
at tests/unit/booking/schema.test.ts:102:15
Test Files 1 failed (1)
Tests 6 passed | 9 skipped (15)
Duration 22.90s
```

The unchanged harness uses only guarded `SAKINAH_TEST_DATABASE_URL` (loopback / 5433 / `sakinah_test`), with no production fallback. No secret values were printed or requested. The sanitized error does not establish whether service availability, connection access or another identity prerequisite caused the failure. No retry, alternate database, guard weakening, wider sandbox permission, real Supabase access, storage operation, commit or push was attempted.

**Unverified / deviation:** Stage 1C implementation has not started. One existing T026 unit file was run early as a local-test readiness check, before T016, to avoid changing application code without a usable required verification path. Step 1 document corrections are complete, but the requested Stage 1C outcome is blocked. Resume only after the owner reviews this record and the local test environment is usable. The owner should review the B35/B36/B09 document wording and task mappings, then check that local PostgreSQL on port 5433/database `sakinah_test` is running and accessible; the same targeted command must pass before relying on database verification. No secret sharing is needed.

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

## Stage 1C review fixes for ec03a99 — 2027-01-01

Scope is limited to the owner's two requested corrections. `settingsFromForm` now uses the existing `toWesternDigits` helper before the whole-number check for both prices and hold hours. Decimal points, signs, exponents and separators remain invalid. `readSettings` and `saveSettings` now emit one server-side diagnostic per caught failure: fixed label `[professional.settings]`, error name and SQLSTATE only, with bounded name syntax and a five-character SQLSTATE check. SQLSTATE is taken from `error.code` or `error.cause.code`; missing/invalid metadata uses fixed placeholders. The user-facing result remains `unavailable`.

Tests were written and run before implementation. The six Arabic/Persian digit unit cases and both missing-log cases failed as expected; the new Chromium case typed Arabic digits successfully but failed to save with the existing price validation message. An initial sandboxed unit attempt could not complete the local database identity check; the same guarded command with local-service access ran all 64 tests with zero skips and reproduced only the eight expected failures. No test guard was changed.

Final verification after the fixes:

```powershell
$env:SAKINAH_TEST_RUN_LOCAL_POSITIVE='1'
node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/unit/professional/settings.test.ts
node scripts/run-e2e.mjs tests/e2e/booking-settings.spec.ts --project=chromium --workers=1
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js src/lib/validation/rules/booking-settings.ts src/lib/professional/settings.ts tests/unit/professional/settings.test.ts tests/e2e/booking-settings.spec.ts
node scripts/check-translations.mjs
git -c safe.directory='C:/sakinah/sakinah handoff' diff --check
```

- Unit: **64 passed, 0 failed, 0 skipped**. Includes Arabic and Persian digits in all three fields, strict numeric syntax, direct/wrapped/missing/invalid SQLSTATE handling, and assertions that submitted values, error messages, queries, parameters, identifiers and connection text never appear in logs.
- Chromium: **15 passed, 0 failed, 0 skipped**, one worker, 2.9 minutes. Includes Arabic digits typed into all three fields, save/reload showing Western digits, and all existing Settings cases in the permitted file.
- Typecheck, changed-file ESLint, translations and whitespace checks: **passed**, exit code 0.
- Successful browser run `bbda001197484fc0`: cleanup complete, exact disposable schema pair removed, mailbox removed, one synthetic provider account and one local stand-in removed, zero storage objects. The failing regression run `fb97c14cbac84b34` also recorded complete cleanup.

Database work used only the existing guarded loopback `sakinah_test` on port 5433 with disposable schemas. `.env.local` was not edited or printed; existing launchers loaded configuration internally. No real database access, migration edits, RLS additions, frozen-reference edits, protection bypass, full check, Firefox or WebKit run occurred. Test outputs remain ignored and excluded from the commit. T027 and Phase 2 were not started. The owner authorised one commit and a normal push to `origin master` after these passing gates, then STOP; this correction does not itself record Stage 1C acceptance or release approval.
