# Quickstart: Slice 005 Validation (future implementation)

This is a run guide for the proposed stages, not permission to implement or migrate. No tests, app server or database operations were run during planning. Planned test files below will be created during implementation; they do not exist yet. No full implementation code or migration bodies are included.

## Prerequisites

- Stage 1A and its local-positive harness were owner-verified on 2026-12-28. T022A and Stage 1B are approved for local test work only. Read [test-environment.md](test-environment.md) for the exact extended migration manifest and exclusions. T007 still gates every real Supabase access.
- Use installed dependencies/Node compatible with package.json. Run from `C:\sakinah\sakinah handoff` in PowerShell.
- Privately configure `.env.local`: `SAKINAH_TEST_DATABASE_URL` must point to a **local database exactly `sakinah_test`** using a direct/session connection. Do not print keys or paste them into chat. Verify target designation before connecting, not by probing a potentially real database. No real-project connection is authorised by this guide.
- Test harness creates unique per-run schemas and synthetic users/professionals/settings/slots. Apply only test schema migrations during the relevant implementation tests. Extensions, auth and any e2e provider must also be test-only. Existing 004 harness comments allowing same-project testing do not override this requirement.
- Use real Postgres; no PGlite for new booking/race tests. Race harness needs separate connections, barriers and exact production constraints. Missing/unverified test DB is a failed prerequisite, not a passing skip.
- Real settings editors, approved consent/retention/deletion/copy and 006 complete flow remain production prerequisites. Synthetic fixtures are not launch data.

## Stage commands and expected proof

Each stage runs only the named relevant suites, commits, then STOP for owner review. Paths in commands are proposed filenames; reconcile to actual files when implementing without expanding test scope.

### Stage 1A — isolation first (T008–T010)

T008 stays inert while the full T009 audit and offline tests are prepared. Label rejection/manifest cases `offline` and connected positive cases `local positive` in T010; require nonzero selected tests. Do not start Playwright or run the full harness file before this gate.

```powershell
npm test -- tests/unit/booking/test-target.test.ts tests/unit/booking/harness.test.ts tests/unit/e2e-support/accounts.test.ts -t "offline"
# Only after T001–T005 approval, complete T009 audit and the offline cases pass:
npm test -- tests/unit/booking/test-target.test.ts tests/unit/booking/harness.test.ts tests/unit/e2e-support/accounts.test.ts -t "local positive"
```

Prove all providers, direct session-helper calls, both Playwright servers and teardown are guarded, including skipped runs. Rejected targets use spies, never probes. Cleanup uses run-created identifiers. Commit T023A, STOP for T022A.

### Stage 1B — schema only (T011–T014/T020)

Run offline proof without the gate first:

```powershell
npm test -- tests/unit/booking/schema.test.ts tests/unit/booking/harness.test.ts tests/unit/booking/test-target.test.ts tests/unit/e2e-support/accounts.test.ts
```

The guarded schema suite is a separate manual owner run. From the repository root in PowerShell, run exactly:

```powershell
$env:SAKINAH_TEST_RUN_LOCAL_POSITIVE = "1"
npm test -- tests/unit/booking/schema.test.ts
$testExitCode = $LASTEXITCODE
Remove-Item Env:SAKINAH_TEST_RUN_LOCAL_POSITIVE -ErrorAction SilentlyContinue
if ($testExitCode -ne 0) { exit $testExitCode }
```

This non-secret gate enables only this named schema test file; it loads `.env.local` privately inside the test and never prints its values. It does not enable the separate Stage 1A local-positive test or e2e helpers. Direct synthetic SQL assertions cover settings defaults/revisions, ownership/indexes, consent, price, notes, immutable offers/fingerprints, exact token/account binding, rollback, terminal deletion and injected fixture timestamps. Actual repository clock-bypass assertions belong to T033 in 2B. No unfinished lifecycle dependency. The test output is sanitized by the harness; share only pass counts, PostgreSQL major version and `runSchemasCleaned=true`, never connection values or keys. Commit T023B only after the owner confirms this run, then STOP for T022B.

### Stage 1C — shared rules (T015–T021)

```powershell
npm test -- tests/unit/booking/validation.test.ts tests/unit/booking/notice.test.ts tests/unit/booking/terms.test.ts tests/unit/booking/eligibility.test.ts tests/unit/booking/lifecycle.test.ts tests/unit/booking/dst.test.ts
npm test -- tests/unit/booking/schema.test.ts -t "lifecycle integration"
```

T020B labels its added cases `lifecycle integration`. Use exact notice boundaries below, independent ticks, invalid contact/500–501 notes, settings and lifecycle rules. Gender is permitted by constitution v1.0.1; T006 approves male/female, empty = not stated. Commit T023, STOP for T022.

### Stage 2A — availability gate, not yet B-02 verified (T024/T025/T034A)

Offline rules and adapter checks (safe from database, provider, and `.env.local` access):

```powershell
npm test -- tests/unit/availability/closures.test.ts tests/unit/availability/weekly-days-off.test.ts tests/unit/availability/slots.test.ts tests/unit/availability/write-lock.test.ts tests/unit/availability/closure-actions.test.ts tests/unit/auth/test-identity-bridge.test.ts
```

After owner review, the guarded local PostgreSQL and Chromium checks are owner-run outside Codex. The PostgreSQL command loads `.env.local` privately through Node; it prints test results only:

```powershell
node --env-file=.env.local .\node_modules\vitest\vitest.mjs run tests/unit/availability/repo.test.ts
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
```

The existing `tests/unit/availability/actions.test.ts` uses PGlite, so it is excluded under the explicit no-PGlite instruction. Its Stage 2A action clock handoff has an offline test in `closure-actions.test.ts`; the local PostgreSQL repository suite remains required.

Run only the four real closure/weekly refusal browser cases (two titles in Arabic and English) in Chromium:

```powershell
npm run test:e2e -- tests/e2e/availability.spec.ts --project=chromium --grep "weekly day off: refused whole|closure: refused over a booked session"
```

Before either owner-run command, privately verify the SQL target is only local `sakinah_test` through the accepted T002/T009/T010 guard. For Chromium, also verify the hosted endpoint and keys belong to the separate disposable `sakinah-tests` project, its private bucket exists, no ordinary `SUPABASE_*` fallback is used, and no real project is selected. Never share connection strings or keys. Report only test counts, PostgreSQL major version, `runSchemasCleaned=true`, selected browser count, and cleanup completion. Booking race proof remains Stage 2B; this checkpoint is NOT YET B-02 VERIFIED.

### Stage 2B — reservation and coordinated races (T026–T034)

**Verified and closed for implementation — 2026-12-30. B-02 VERIFIED.** The owner confirms the final real PostgreSQL race and required Chromium runs passed. Retain the successful evidence across runs; do not rerun these green suites for closeout:

| Suite | Passing result |
|---|---|
| `tests/unit/availability/repo.test.ts` | 43/43 |
| `tests/unit/availability/actions.test.ts` | 101/101 |
| `tests/unit/booking/repo.test.ts` | 27/27 (25 PostgreSQL, 2 offline) |
| `tests/unit/booking/races.test.ts` | 42/42 |
| Chromium `availability.spec.ts`, weekly day-off "refused whole" and closure "refused over a booked session", ar/en | 4/4; preflight and guarded startup passed |

The [Stage 2B closing record](tasks.md#stage-2b--reservation-lifecycle-and-b-02-proof) maps every acceptance criterion to the passing evidence. The complete result is 213 repository/race cases across successful runs plus four Chromium cases, with no claim of a combined rerun. Earlier targeted offline, codec, lint, translation and type evidence is retained. No full check was run at this checkpoint.

Cleanup is complete: PostgreSQL harness application/auth schemas were cleaned; the final browser receipt `.test-runs/9b0549d801ab4378.jsonl` records removal of the exact schema pair, mailbox, 5 synthetic provider accounts and 5 local stand-ins, with 0 storage objects. `test-results/.last-run.json` records passed with no failed tests. These existing local records and owner confirmation were reviewed without service access. Ignored run receipts, mailbox files and `.env.local` must not be committed.

**Owner action: manual Stage 2B commit only.** Exact message: `Complete Stage 2B reservation lifecycle and verify B-02`. T026–T034 are complete; T036 stays pending until the manual commit exists. Then STOP for T035 post-commit owner review before any Stage 3 work. No test rerun, deployment or real migration is requested. B-06 remains deferred; T007 still requires a fresh explicit owner yes for any real-project access.

### Stage 3 — discovery/picker (T042/T043)

```powershell
npm test -- tests/unit/discovery/view.test.ts tests/unit/discovery/repo.test.ts tests/unit/availability/visibility.test.ts
npm run test:e2e -- tests/e2e/discovery.spec.ts --project=chromium
```

Prove public allowlists, AND filters, locale sorting, optional content, visibility and all slot states. Switch languages with selected slot preserved. Both languages/all widths, keyboard and axe. Commit T045, STOP for T044.

### Stage 4A — reservation and terms (T053/T054/T057)

```powershell
npm test -- tests/unit/booking/actions.test.ts tests/unit/booking/access.test.ts tests/unit/booking/terms.test.ts tests/unit/booking/repo.test.ts
npm run test:e2e -- tests/e2e/booking.spec.ts --project=chromium
```

Guest and already verified client, two ticks, invalid contacts/500–501 notes, stale selections, exact replay, same-revision stale offer IDs after locale/floor/consent refresh, both settings race orders. Preserve slot/attempt and UTC/price on language switch; show reference/cutoff without booking-created email/promise. Valid settings/approved consent with missing 006 readiness still refuse production reservation. Commit T059A, STOP for T058A.

### Stage 4B — auth continuation (T055/T056/T057B)

```powershell
npm test -- tests/unit/booking/continuation.test.ts tests/unit/auth/redirects.test.ts tests/unit/auth/confirm-email.test.ts tests/unit/auth/sign-up.test.ts tests/unit/auth/sign-in.test.ts tests/unit/auth/tokens.test.ts tests/unit/onboarding/confirm-hook.test.ts
npm run test:e2e -- tests/e2e/booking-auth.spec.ts --project=chromium
```

Exact token/account context, concurrent resend/confirm/attach, interruption recovery, cross-device confirmation then sign-in, wrong role/email/foreign ownership and neutral duplicate contacts. Used links stay single-use; unfinished signup leaves guest booking intact. Rerun only changed integrated cases from 4A if needed. Commit T059, STOP for T058.

### Stage 5 — controlled time, accessibility and finish

Before DST, T060 extends/runs clock and account-helper unit cases. Its browser run uses a dedicated fresh isolated app/clock, one worker and serial cases, no concurrent suites or reused server. Seed session timestamps from that same clock.

```powershell
npm test -- tests/unit/auth/clock.test.ts tests/unit/e2e-support/accounts.test.ts
npm test -- tests/unit/booking/lifecycle.test.ts tests/unit/booking/access.test.ts tests/unit/booking/repo.test.ts
npm run test:e2e -- tests/e2e/booking-dst.spec.ts --project=chromium --workers=1
# Stop the dedicated DST app/clock before ordinary suites.
npm run test:e2e -- tests/e2e/discovery.spec.ts --project=chromium --workers=1 --grep "guest discovery|signed-in client reuses"
npm run test:e2e -- tests/e2e/booking.spec.ts --project=chromium --workers=1 --grep "guest reservation|verified client"
npm run test:e2e -- tests/e2e/booking-auth.spec.ts --project=chromium --workers=1 --grep "guest-first signup|selection/sign-in return"
npm run test:e2e -- tests/e2e/availability.spec.ts tests/e2e/availability-keyboard.spec.ts --project=chromium --workers=1 --grep "weekly day off: refused whole|closure: refused over a booked session|keyboard only: skip link|weekly day off over a booked session is refused|a refused add keeps focus"
npm run check
```

Reconcile all grep/title selections to actual relevant titles and require nonzero matches. T060–T062 own targeted proof as built; T066 owns the routine final check plus final separate Chromium evidence after accepted fixes, not an instruction to duplicate unchanged intermediate runs. No Firefox/WebKit. All providers/DB consumers, including exceptional full checks, pass T009/T010 first.

Run the routine full check once at the end of the whole slice and retain that final gate. **CLAUDE.md:** Exception: if a targeted test reveals something that looks like a regression affecting earlier stages, run the full check early to localize it. This rule is about skipping the routine repeat, not skipping real debugging.

Verify each new screen at 360/768/1280 in Arabic/English, no overflow, focus/labels/44px/axe, and unchanged confirmed entitlement under visibility/billing inputs. Real settings, approved privacy/copy and 006 remain release blockers. Commit T068, STOP for T067; no deployment or next slice.

## Rule matrix

- Notice delta: 2h minus 1ms, exactly 2h, 4h, exactly 14h, 14h plus 1ms; each opt-in on/off. Two-hour floor and >14 standard are exact.
- Standard: session +20 elapsed hours, hold 24 -> cutoff +8 hours; hold 1 -> +1 hour.
- Short notice: session +4 hours, hold 24 -> +3 hours; hold 1 -> +1 hour; at +2 hours -> +1 hour cutoff. At +14 hours opt-in is still required.
- Timely short upload -> due +60m, escalation +30m, capped by session bound; advancing through upload cutoff while review stays protected. Standard pending review escalates at stored deadline. Rejection/reupload never resets original cutoff.
- Lifecycle: paired reserve/confirm/release; no link/no authority cannot confirm; stale job cannot release confirmed/new owner; billing/availability events cannot cancel confirmed; no ledger accrual on awaiting.

## Both Cairo DST fixtures

Use injected fixed clock in rules/repos and controlled browser/server clocks in Chromium. Existing `src/lib/auth/clock.ts` supports test offsets only outside production; extend test harness with an exact frozen instant if offset alone drifts. Never enable public clock manipulation in production. Freeze both sides for the same instant and reset after each case. Use a dedicated fresh isolated app/clock, one worker and serial DST cases with no concurrent suites or reused server. Seed auth/session timestamps from that frozen clock instead of database now(); run T060 clock/helper tests before use. Stop the DST process before ordinary suites. Set test professional weekdays to [] so Friday is intentionally open; 60-minute daytime session respects existing slot window/no-cross-midnight rules.

| Case | Creation UTC | Session UTC | 24h-setting cutoff UTC | Expected Cairo session |
|---|---|---|---|---|
| Spring | 2026-04-23T16:00:00Z | 2026-04-24T12:00:00Z | 2026-04-24T00:00:00Z | April 24, 15:00 |
| Autumn | 2026-10-29T16:00:00Z | 2026-10-30T12:00:00Z | 2026-10-30T00:00:00Z | October 30, 14:00 |

Each session is 20 elapsed hours away and hold 8 elapsed hours; the hold crosses the transition. Local Node Intl verification during planning: April 23 21:59:59Z is Cairo 23:59:59, 22:00Z is April 24 01:00; October 29 20:59:59Z is 23:59:59, 21:00Z repeats 23:00. Resolve by `Africa/Cairo` every time, never encode those offsets as production logic.

For both locales, observe before/after transition and after repeated-hour boundaries: stored instants unchanged, countdown equals cutoff minus controlled now, no extra/lost hour, no duplicate reservation, same replay deadline. Repeat request with device timezone outside Cairo. Test Cairo grouping/weekday against UTC-date boundary separately. Session itself never crosses midnight. Unit tests prove elapsed math; actual reservation/readback and Chromium prove stored/displayed flow.

## Manual owner work before live release

Approve draft interface/consent wording; provide retention/deletion decision; review DRAFT gender labels under T064; schedule real settings screens and 006 notifications/expiry/review. No secrets in chat. Real migration, deployment or connection needs explicit owner permission at that time; this guide supplies none.

## Connected-test safety prerequisite

Use only owner-approved `SAKINAH_TEST_DATABASE_URL` for an explicitly approved local endpoint and database exactly `sakinah_test`; no fallback to or reassignment of `DATABASE_DIRECT_URL`. Complete T001–T005 approvals, then the full T009 audit and T010 offline rejection tests before ANY connected test, application-server startup or teardown. Verify local server/database identity and owner-enabled `btree_gist` before writes. SQL isolation alone does not isolate auth, storage or email. Both Playwright servers, all helpers and run-owned cleanup must pass the same provider gate. No rejected target is probed. The tasks document owns this gate; no connection is authorised by this document.
