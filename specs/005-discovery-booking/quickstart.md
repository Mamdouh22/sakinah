# Quickstart: Slice 005 Validation (future implementation)

This is a run guide for the proposed stages, not permission to implement or migrate. No tests, app server or database operations were run during planning. Planned test files below will be created during implementation; they do not exist yet. No full implementation code or migration bodies are included.

## Prerequisites

- Owner reviews plan and any affected governance gate before implementation; later tasks is a separate requested step.
- Use installed dependencies/Node compatible with package.json. Run from `C:\sakinah\sakinah handoff` in PowerShell.
- Privately configure `.env.local`: `SAKINAH_TEST_DATABASE_URL` must point to a **local database exactly `sakinah_test`** using a direct/session connection. Do not print keys or paste them into chat. Verify target designation before connecting, not by probing a potentially real database. No real-project connection is authorised by this guide.
- Test harness creates unique per-run schemas and synthetic users/professionals/settings/slots. Apply only test schema migrations during the relevant implementation tests. Extensions, auth and any e2e provider must also be test-only. Existing 004 harness comments allowing same-project testing do not override this requirement.
- Use real Postgres; no PGlite for new booking/race tests. Race harness needs separate connections, barriers and exact production constraints. Missing/unverified test DB is a failed prerequisite, not a passing skip.
- Real settings editors, approved consent/retention/deletion/copy and 006 complete flow remain production prerequisites. Synthetic fixtures are not launch data.

## Stage commands and expected proof

Each stage runs only the named relevant suites, commits, then STOP for owner review. Paths in commands are proposed filenames; reconcile to actual files when implementing without expanding test scope.

### Stage 1 — schema and shared rules

```powershell
npm test -- tests/unit/booking/notice.test.ts tests/unit/booking/lifecycle.test.ts tests/unit/booking/terms.test.ts tests/unit/booking/validation.test.ts tests/unit/booking/schema.test.ts tests/unit/booking/dst.test.ts
```

Expected: boundaries below pass; direct database insert of a second active booking is rejected by named unique index; terminal history permits new active ownership; invalid piastre value/owner/consent fails; missing settings cannot reserve. No UI yet, no e2e needed. Constitutional professional-gender clarification must precede that field's implementation.

### Stage 2 — explicit 004 repair and reservation transaction

```powershell
npm test -- tests/unit/availability/closures.test.ts tests/unit/availability/weekly-days-off.test.ts tests/unit/availability/actions.test.ts tests/unit/availability/repo.test.ts tests/unit/booking/races.test.ts tests/unit/booking/repo.test.ts
npm run test:e2e -- tests/e2e/availability.spec.ts --project=chromium --grep "closure|weekly|protected"
```

Choose the actual relevant existing e2e test titles when implementing (do not accept zero matched tests). Prove every schedule in [transactions](contracts/transactions.md) with separate Postgres connections, including closure INSERT after booking reads an empty closure set, both weekday/whole-day/part-day directions, absent weekly row, overlap/adjacency, hold versus delete/block, rollback and same-slot contention. Assert neither operation reports incompatible success. Same-attempt retry retains deadline/reference. Different professionals proceed independently. Rerun 004 protective tests as this stage's own regression gate.

### Stage 3 — discovery/picker

```powershell
npm test -- tests/unit/discovery/view.test.ts tests/unit/discovery/repo.test.ts tests/unit/availability/visibility.test.ts
npm run test:e2e -- tests/e2e/discovery.spec.ts --project=chromium
```

Synthetic approved/unapproved professionals, complete/missing settings, optional fields and real state combinations. Assert AND filters, locale name ordering, role filter, no favorites-only, empty states, existing badge and no licence numbers; missing bio/career hidden, no fabricated ratings/languages. All false gate results suppress slots through direct requests. All states/closures/notice thresholds use shared rules. Gender cases await owner clarification.

### Stage 4 — reservation/guest/account flow

```powershell
npm test -- tests/unit/booking/actions.test.ts tests/unit/booking/access.test.ts tests/unit/booking/continuation.test.ts tests/unit/booking/terms.test.ts
npm run test:e2e -- tests/e2e/booking.spec.ts tests/e2e/booking-auth.spec.ts --project=chromium
```

Also run only existing auth unit files touched by return/sign-up/confirmation changes, including hostile redirects and duplicate-contact responses. Guest and signed-in client complete booking without payment; summary has actual price/duration/reference/deadline. Independently unset each consent tick; both cases refuse. Price/policy edit during form returns new offer with no hold; require fresh acceptance, then repeat with another edit. Concurrent settings/booking writes respect parent-lock order and snapshots.

Sign-in returns to selection, rechecks stale slots and prefills only own details. Optional signup starts after guest booking; abandonment/unconfirmed email keeps hold. Confirmation followed by sign-in returns to reservation. Verify correct-email/specific-capability attachment, wrong email/phone-only/other reservation refusal, replay, no account enumeration, and unchanged hold. Test no public/guest summary leaks notes or another client's data.

Also test individual/couple switches with fresh displayed price and cleared acceptance, forged type with old offer, locale policy-text changes, multiple pending continuations for one account, exact confirmation-token binding and replacement on resend, cross-device confirmation, and existing-account return with only its specific capability.

### Stage 5 — controlled time, accessibility and completion

```powershell
npm run test:e2e -- tests/e2e/booking-dst.spec.ts --project=chromium --workers=1
# Stop the dedicated DST app before ordinary suites.
npm run test:e2e -- tests/e2e/booking.spec.ts tests/e2e/discovery.spec.ts tests/e2e/booking-auth.spec.ts --project=chromium
npm run check
```

Run full check **once at the end of the whole slice**, not per stage. It currently does not include e2e; targeted Chromium above is separate. Do not run Firefox/WebKit. An earlier full check is only the stated exception for a suspected earlier-stage regression. All DB-dependent tests must still use the designated test target.

Expected: each new screen at 360/768/1280 in Arabic/English, no horizontal scroll, keyboard/touch, visible focus/labels/44px targets and axe. Confirmed state/link entitlement remains when public visibility false or a synthetic billing-block event arrives; future 006/billing stages own real endpoint/event integration. Final commit then STOP; do not deploy automatically.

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

Approve draft interface/consent wording; provide retention/deletion decision; clarify constitutional professional-gender wording/vocabulary; schedule real settings screens and 006 notifications/expiry/review. No secrets in chat. Real migration, deployment or connection needs explicit owner permission at that time; this guide supplies none.

## Connected-test safety prerequisite

Use only owner-approved `SAKINAH_TEST_DATABASE_URL` for an explicitly approved local endpoint and database exactly `sakinah_test`; no fallback to or reassignment of `DATABASE_DIRECT_URL`. Complete T001?T005 approvals, then the full T009 audit and T010 offline rejection tests before ANY connected test, application-server startup or teardown. Verify local server/database identity and owner-enabled `btree_gist` before writes. SQL isolation alone does not isolate auth, storage or email. Both Playwright servers, all helpers and run-owned cleanup must pass the same provider gate. No rejected target is probed. The tasks document owns this gate; no connection is authorised by this document.
