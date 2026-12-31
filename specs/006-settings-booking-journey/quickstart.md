# Slice 006 validation guide

Future implementation/review guide only. No application tests, migrations, browser sessions, mail sends or services were run during Plan. Commands below become applicable only after implementation is authorised and the named checks exist. This is not `/speckit.tasks` or a release procedure.

## Prerequisites and safe setup

Use the installed Node/dependencies for this repository (Node >=22.12.0); no upgrade/reinstall required by Plan. Read root instructions and relevant installed Next guides before code. Reconcile affected entries in [source-alignment.md](source-alignment.md) before behavior changes. Keep booking/consent release approvals false.

Use only synthetic professionals/clients/guests/staff and fixtures in the existing test harness. Secrets stay in `.env.local`; never paste or print them. The test database guard requires approved loopback PostgreSQL port **5433**, database **sakinah_test**, distinct from production, with per-run app/auth schemas. The e2e wrapper allocates run identity/schema pair/mailbox ledger; do not bypass it with direct Playwright commands. Test Supabase/provider configuration must satisfy its existing guard; no real accounts/files/money. Mail uses `dev-file`, not real Resend recipients. If test prerequisites fail, stop the affected validation rather than weakening guards or switching to production.

Later implementation must extend test schema manifests for additive 006 objects and isolated test server selection for new spec filenames; `playwright.config.ts` currently recognises specific discovery/booking names. DST test retains its exclusive app/clock run. Proposed new tests below must be added by later Tasks/implementation and named explicitly; a missing test is not a passing check. No manual `db:migrate` or production SQL is part of this guide.

## V1 — Profile field and authority proof (Phase 1)

Create two approved synthetic professionals plus client, applicant/rejected and ungranted admin fixtures. As owner, save/reopen public display name independent of account/application name; test single word and 3/100 inclusive versus 2/101/invalid characters. Test required experience 0/60 and blank/fraction/out-of-range. Bio blank-clear and 20/600 bounds; no invented content/translation.

Save listed/custom/mixed/custom-only/>5 specialties; refuse none/blank/101-character custom label. Verify trimmed exact/case duplicates and explicitly listed precedence without semantic merging or promotion. Directory text search finds custom labels; filter choices/matching/order stay 005. Career titles/institutions 1/150, descriptions 1,000, optional years 1900/current Cairo year, end >= start, omitted end not “Present,” chosen order. Test Cairo-year difference from UTC/device. All display is plain text.

Attempt every private read/write as non-owner/unapproved/granted or ungranted internal user; refuse edits and receipt/evidence bypass. Licence support leaves approved evidence effective. Role/badge/approval/account/application evidence never changes.

## V2 — Handle and data compatibility proof (Phase 1)

Seed known current handles/approved application values into a synthetic pre-006 schema. Validate independent editor initialization, no evidence/account mutation, no invented defaults. Rename repeatedly, visit old URL under visible/hidden conditions, clear to ID URL, reclaim own previous handle, and race two professionals for the same canonical current/historical handle. Exactly one owner retains it; no old URL changes professional identity. Verify existing no-review/missing-content behavior and private-field exclusion.

## V3 — Settings, reservation and retry proof (Phase 1)

Validate both whole-EGP prices 50/5000, hold 1/72/default24, opt-in off; policies 5,000 versus 5,001, exact line breaks/fallback and absent whitespace. Use final B09 examples (case-insensitive suffix, surrounding trim, punctuation/long prefix; missing/multiple @, wrong suffix, URL, internal whitespace/invisible refusal) and B10 equivalent phone forms. Never claim destination verification. Either valid method alone books; neither saves an otherwise valid draft but prevents any hold. Malformed nonblank input refuses the **whole** save even with another valid method.

Use deterministic lock barriers for settings-versus-reserve in both orders: changed prices/policies/hold/opt-in atomically update revision; stale price/policy requires fresh separate acceptances. Payment-only edit uses creation-time current methods without renewed acceptance. Failed save changes no revision; incomplete settings creates no hold. Competing clients have one active owner; same reservation retry returns same booking/cutoff and no extra mail intent. Stale editor save cannot overwrite newer fields. Existing booking snapshots and confirmed status/time/link remain unchanged, even under public/billing visibility changes.

## V4 — Private receipt and review proof (Phase 2)

Use synthetic valid JPG/PNG/PDF fixtures, including actual readable content at exactly **5,242,880 bytes**, plus one byte over, empty, multiple, misleading extension/MIME, corrupt/unreadable/password-protected samples. A separate isolated deployment transport check must demonstrate the full approved byte limit through staged upload/finalisation; local Action/body-limit assumptions are insufficient.

At cutoff −1 instant, cutoff and cutoff +1, complete server validation then locked acceptance: only strictly-before new acceptance succeeds; beginning upload before cutoff is insufficient. Interrupt storage/finalisation/DB writes, repeat exact accepted request after cutoff, and reuse key with different bytes. No false review, new clocks/event or partial current-receipt write. Current-only review/private old versions/abandoned exclusion; authorise fresh 60-second links, fail expiry/reopen without a new check. Clients uploading proof do not gain receipt-view links; internal staff always fail receipt/private-note access.

Reject with trimmed 10/500 valid and 9/501/blank invalid reasons; check booking-page-only display. Replace timely and preserve cutoff/raised escalation. Confirm only owning professional with per-booking HTTPS link/current receipt/version strictly before start; reject internal/attestation/automatic confirmation and missing/bad URL. Race confirm/reject/cancel/expiry; one current valid result, paired slot state and unchanged evidence.

## V5 — Tracking, cancellation and refund proof (Phase 2)

Reference + normalised booking email OR phone works; code alone/wrong contact/other account/forwarded link discloses nothing. Test combination 4→5 and origin 19→20 failures within 15 minutes, neutral 15-minute pause, matching requests blocked while paused, new combinations during origin pause, expiry of pause and nonexistent identities. No deadline/state change, normalisation bypass or implicit guest attachment. Lost reference leads only to existing human support.

Cancel each active state as entitled guest/client/owning professional before start; staff requires explicit active grant and escalation/dispute context. Test required professional/internal 10–500 reasons, optional client <=500, terminal repeat and at/after-start ordinary refusal. Paired cancellation only releases matching current owner; reopened slot still uses eligibility. Post-start staff records outcome rather than ordinary cancellation/release.

Exercise all four mandatory full-refund cases versus conflicting policy, manual saved-policy review for client cancellation and separate professional report/client acknowledgement/dispute/staff outcome. No verified-payment claim or transfer/deadline/tiers invented. Classify professional cancellation exactly12h/<12h as late and >12h separately using UTC across DST; no ledger effects. Unavailable saved destination allows paid same-booking timely proof, unpaid other-saved-method/support only. Insufficient receipt-dependent dispute stays unresolved.

## V6 — Timed work, concurrency and historical rows (Phase 2)

Advance synthetic clock over exact 2h/14h notice limits, shorter hold, standard saved deadline, short receipt acceptance +30/+60 minutes and start. Repeat for each newly accepted replacement, accepted replay and already-raised escalation. Review stays held through cutoff/start; confirmation/join denied if still unconfirmed at start, full-refund obligation visible. Already-confirmed access remains.

Overlap duplicate workers, crash/lease recovery, cancel/confirm and old expiry A after a new owner B reserves; no stale release or duplicated logical escalation. Test pre-006 rows without payment snapshots: explicitly missing original instructions, no live-destination fabrication, history and confirmed entitlement preserved. Include terminal history after slot deletion and original FK/immutability/terms trigger checks. Missing original evidence remains an activation review item, not a silent migration repair.

## V7 — Notification matrix and failure proof (Phase 2)

Exercise every row/recipient in [notification contract](contracts/notifications.md) using isolated mailbox/fake transport. Verify saved client email/current verified professional email/configured internal inbox, guest reference, protected affected-booking URLs and confirmation joining link. Disable optional preferences and confirm service messages still enqueue. Assert no receipt bytes/attachments/view URLs/private notes; no rejection reason in subject/body/preview/URL.

Measure event-to-submission <=two minutes with normal service; no inbox guarantee. Deduplicate logical replay, retain distinct replacement events; crash between commit/dispatch/acknowledgement and recover leased work. Fake temporary failure delays 1/5/15/60 minutes then persistent final-follow-up flag; permanent/ambiguous failures handled honestly. Failed confirmation email leaves confirmed page/join access usable; every mail failure leaves status/hold/deadlines unchanged. No reminder/rating/marketing event added.

## V8 — Accessibility, visual and release gate proof (both phases)

Exercise Arabic/English at 360/768/1280: no horizontal page scroll, correct mirroring/logical properties, Western digits, authored text/fallback, labelled fields, keyboard/focus, touch/44px targets, existing tokens/controls. Capture affected discovery/profile/picker/reservation, new editors/payment/status/client/professional/staff screens and all error/retry/empty states. Owner must actually review and accept each applicable locale/width cell; screenshot/test success alone is not acceptance.

Verify booking/consent approvals stay false while any source/legal/copy/privacy/retention/visual/setup/operations gate is missing. Retention/deletion jobs remain excluded, existing cleanup/upcoming-session protections intact; release waits if separately owned policy tooling is required. No tests may turn real booking on. Complete the [release register](source-alignment.md) and obtain separate explicit approval before enablement; production access separately requires a fresh yes at that moment.

## Future targeted commands and evidence

Run commands from repository root only during the authorised stage. These current regression files exist; run only those touched by that stage, not this entire block automatically:

```powershell
npm test -- tests/unit/booking/terms.test.ts tests/unit/booking/races.test.ts tests/unit/booking/schema.test.ts
npm test -- tests/unit/booking/lifecycle.test.ts tests/unit/booking/notice.test.ts tests/unit/booking/access.test.ts tests/unit/booking/dst.test.ts
npm run test:e2e -- --project=chromium tests/e2e/discovery.spec.ts tests/e2e/booking.spec.ts
npm run test:e2e -- --project=chromium tests/e2e/booking-dst.spec.ts
```

Later Tasks must add focused profile/settings/receipt/refund/lookup/outbox/worker tests and corresponding explicit commands. Proposed names (not yet created): `tests/unit/professional/*.test.ts`, `tests/unit/booking/{receipts,refunds,tracking,notifications,workers,compatibility}.test.ts`, `tests/e2e/booking-settings.spec.ts`, `tests/e2e/booking-journey.spec.ts`. Select concrete files, not a broad wildcard suite, for each stage. Extend test harness/provider adapters where required; no production test target fallback.

After **all** Slice 006 stages, run `npm run check` exactly once plus the targeted Chromium files for changed journeys. Earlier full check is allowed only when targeted evidence shows an earlier-stage regression. No Firefox/WebKit routine run. Record actual commands/results, synthetic run ledger/mailbox evidence, race outcomes and owner visual decisions; a planned check is never reported as passed. Each authorised implementation stage tests, commits and stops for owner review. Plan itself ends before all these actions.
