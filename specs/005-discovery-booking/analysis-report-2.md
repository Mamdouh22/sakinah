# Specification Analysis Report: 005-discovery-booking (second review)

Date: 2026-12-27. Reviewed revision: **201665a**, following documentation commits **1a48b41** and **9039a62**. **Verdict: no remaining document findings identified.** This is planning readiness subject to existing owner gates, not implementation approval, passing test evidence or production readiness.

Skill: [.claude/skills/speckit-analyze/SKILL.md](../../.claude/skills/speckit-analyze/SKILL.md), version 1.4.9.dev0. The analysis was read-only against revised artifacts. The owner's explicit instruction authorises this report file and its separate commit, overriding the skill's display-only report default. No application code, tests, app servers, database connections or migrations were run or changed. No secrets were read. Frozen references, next.config.ts and phase2.md were untouched.

Prerequisites ran once with a process-only PowerShell execution-policy override and SPECIFY_FEATURE_NO_PERSIST=1. Returned FEATURE_DIR was C:\sakinah\sakinah handoff\specs\005-discovery-booking and AVAILABLE_DOCS contained research.md, data-model.md, contracts/, quickstart.md and tasks.md; spec/plan/tasks were present. No .specify/extensions.yml exists, so no before/after hooks apply.

Scope: AGENTS.md, CLAUDE.md, brief.md, commission.md, constitution **1.0.1**, all revised 005 artifacts and the original historical report; the B-06 additions to 004's backlog; relevant existing auth/token and validation-limit definitions as contract cross-checks. Frozen design/UI vocabulary was searched read-only. Static document inventories checked task IDs, stage boundaries, field citations, commands and links; these are not application tests. Paths below are relative to this slice unless stated otherwise.

## Findings

| ID | Category | Severity | Location(s) | Summary | Recommendation |
|---|---|---|---|---|---|
| — | — | — | Revised artifacts | No remaining actionable consistency, coverage or constitution findings identified. | Preserve the documented gates during any separately authorised implementation. |

| Severity | Count |
|---|---:|
| Critical | 0 |
| High | 0 |
| Medium | 0 |
| Low | 0 |
| **Total** | **0** |

The original report's 17 findings are addressed **in the documents**. Existing runtime defects, especially B-02 and inherited protection-rule duplication, are not claimed fixed: the revised tasks now schedule their changes and proof. B-06 is an explicit owner-approved deferral, not a repaired race or weakening of the booking invariant.

## Original-finding disposition

| Finding | Revised evidence | Result |
|---|---|---|
| F01 | tasks.md:72,82,89; contracts/lifecycle.md:22 | Shared protection definition and SLOT_DURATION_MAX consolidation now explicitly includes repository and screen; delegation/drift checks retained alongside persistence defences. |
| F02 | plan.md:18,93,103; research.md:65,77; quickstart.md:9,139; contracts/transactions.md:59,69 | All current execution guidance uses SAKINAH_TEST_DATABASE_URL, approved local sakinah_test and no production fallback/reassignment. Original report remains historical evidence. |
| F03 | tasks.md:35–37; quickstart.md:18–28 | Full SQL/auth/storage/mail/helper/both-server/teardown audit and offline rejection cases precede any connected operation; cleanup is run-owned. |
| F04 | contracts/transactions.md:36–41; tasks.md:81,88 | Authorised attempt lookup precedes live-slot requirement; durable replay after terminal release/deletion explicitly tested, including foreign/changed-payload refusal. |
| F05 | data-model.md:73–84; contracts/interfaces.md:16–29; tasks.md:57,113,116 | Immutable offer ID with append-only complete tuple versions; old in-flight same-revision refresh tests. |
| F06 | contracts/interfaces.md:43–45; data-model.md:93–110; tasks.md:125–131 | Exact token/account identity handoff, atomic issue/bind/consume, consistent account/token/continuation locks, provider-after-commit and single-use-preserving failure recovery. |
| F07 | data-model.md:70–110; tasks.md:47 | Canonical field tables exist before T013 citations; every named field has an exact implementing-task citation. |
| F08 | spec.md:27,89; tasks.md:72,82,89 | Owner-approved date/count plus existing bookings-area navigation; specific affected-booking destination deferred to 006. |
| F09 | tasks.md:139,145,151–161; quickstart.md:92–108,122 | Dedicated fresh isolated app/clock, serial one-worker DST run, no concurrent suite/reuse, session timestamps aligned and helper tests before use. |
| F10 | tasks.md:12,145,162; plan.md:83; quickstart.md:108 | CLAUDE.md regression exception restored verbatim; routine final full check and separate Chromium gate retained. |
| F11 | tasks.md:28; data-model.md:26; contracts/interfaces.md:7 | Constitution v1.0.1 permission resolved; T006 approved male/female, optional/empty-as-not-stated. No conflicting source vocabulary found; Arabic labels remain draft. |
| F12 | checklists/requirements.md:8 | Dated historical banner distinguishes original specify notes from current readiness without changing checkboxes/history. |
| F13 | tasks.md:61,103,115,117,131 | Explicit invalid/absent contact, 500/501 notes, locale-switch identity/time/price, no booking email/promise and isolated missing-006 production-block assertions. |
| F14 | plan.md:67–83; tasks.md:31–167; quickstart.md:18–110 | 1A/1B/1C, 2A/2B, unchanged 3, 4A/4B and unchanged 5; each has targeted proof, own commit and owner STOP. 2A is not yet B-02 verified. |
| F15 | contracts/transactions.md:13–22,63; tasks.md:86; ../004-availability/research.md:116 | Writer matrix adopted; unrelated insert progress remains mandatory; overlapping creation schedule explicitly deferred as B-06. |
| F16 | tasks.md:57–63,81,88,111–112,139 | Decided price/hold validators added once; currency labels translated; zoned UTC boundaries and explicit injected timestamp proof. |
| F17 | quickstart.md:18–110; plan.md:83; tasks.md:149–162 | Run guide mirrors checkpoint-owned test files, includes guard/helpers/eligibility/repository/keyboard coverage and separates DST; obsolete check/e2e claim removed. |

## Coverage summary

All **20 FRs and 10 SCs** require buildable work or a verifiable release gate; none is excluded as a business KPI. “Yes” means planned task coverage, not implemented or passing. 006 runtime behaviour is credited only for in-scope shared-rule/persistence proof and the production-release block.

| Requirement key | Has task? | Implementing tasks | Test/verification tasks | Notes |
|---|---|---|---|---|
| FR-001 | Yes | T037–T041 | T042/T043/T057 | Directory/profile/picker; AND filters, locale ordering. |
| FR-002 | Yes | T011/T037–T041 | T042/T043 | Public allowlist, optional approved gender, badge and absent content. |
| FR-003 | Yes | T018/T026/T037 | T019/T033/T042/T053 | Shared visibility on read and write. |
| FR-004 | Yes | T018/T025–T027/T037/T040 | T019/T029–T034/T042 | Shared eligibility; writer matrix distinguishes B-06. |
| FR-005 | Yes | T016/T018/T047/T052 | T019/T042/T061 | Exact notice/cutoff and shared 006 review boundary. |
| FR-006 | Yes | T015/T046–T052/T052B | T019/T053/T055–T057/T057B | Invalid contact/500–501 notes; sign-in return and independent ticks. |
| FR-007 | Yes | T017/T026/T047/T048 | T019/T033/T054/T057 | Immutable acceptedOfferId and complete tuple comparison. |
| FR-008 | Yes | T012–T015/T026/T047 | T020/T032/T033/T053/T057 | Atomic hold, immutable summary/reference. |
| FR-009 | Yes | T016/T026/T047 | T019/T021/T033/T060/T061 | Post-lock injected time and truthful cutoff. |
| FR-010 | Yes | T014/T026/T027 | T020/T032/T033/T053 | Named unique index; replay after terminal deletion. |
| FR-011 | Yes | T024–T026 | T034A/T029–T034 | Availability-side checkpoint explicitly not B-02 proof; 2B proves races. |
| FR-012 | Yes | T018/T025/T027/T046 | T019/T032/T034/T061 | Confirmed protection and existing bookings-area navigation. |
| FR-013 | Yes | T018/T027 | T019/T020B/T033/T061 | Shared confirmation primitive; actual 006 endpoints excluded. |
| FR-014 | Yes | T018/T027 | T019/T033/T061 | Paired release, version/current owner, review never blindly releases. |
| FR-015 | Yes | T011–T016/T026/T040/T047 | T019/T020/T021/T033/T060 | Integer piastres, translated labels, UTC boundaries, no DB-clock bypass. |
| FR-016 | Yes | T015/T041/T048/T052/T052B | T043/T054/T057/T057B/T060/T062/T064 | Actual locale switching, neutral draft copy, translated labels. |
| FR-017 | Yes | T015–T018/T025–T027/T037 | T019/T034A/T034/T042/T061 | Protection definition/duration limit consolidated with delegation checks. |
| FR-018 | Yes | T012–T015/T017/T046/T049–T052 | T020/T042/T053/T055/T064 | Server authority; separate consent; no invented retention. |
| FR-019 | Yes | T039–T041/T047/T052/T052B | T043/T057/T057B/T062 | Both locales, all widths, focus, labels, targets, axe. |
| FR-020 | Yes | T008–T010/T028/T063 | T019–T021/T029–T034/T043/T053–T057/T057B/T060–T066 | First-run provider gate; targeted checks/commits/STOPs. |
| SC-001 | Yes | T037–T041/T046–T052/T052B | T043/T057/T057B/T062 | Guest/client × ar/en × three widths. |
| SC-002 | Yes | T014/T026/T027 | T020/T032/T033 | At most one owner; replay cutoff preserved. |
| SC-003 | Yes | T024–T026 | T029–T034 | Both orders, phantom, default/custom weekdays and rollback. |
| SC-004 | Yes | T017/T026/T048 | T019/T033/T054/T057 | Old IDs cannot accept refreshed text at unchanged revision. |
| SC-005 | Yes | T016/T026/T040/T047 | T021/T060 | Dedicated serial one-worker DST process/clock and matching session seeds. |
| SC-006 | Yes | T018/T025/T027/T046 | T019/T032/T034/T061 | Availability refusals and synthetic confirmed entitlement. |
| SC-007 | Yes | T018/T026/T037/T046 | T033/T042/T043/T053/T055/T061 | No private data leak; all false visibility outcomes checked. |
| SC-008 | Yes | T049–T051 | T055/T056/T057B | Exact token binding; failure recovery and no contact-only attachment. |
| SC-009 | Yes | T015/T017/T047/T052/T063 | T019/T020/T053/T057/T064/T065 | Two acceptances; explicit production readiness refusal. |
| SC-010 | Yes | T016/T018/T047/T052/T063 | T019/T057/T057B/T061/T064–T066 | Notice boundaries; no booking-created email/promise; 006 release gate. |

### User-story and edge-case coverage

| Scenarios | Planned implementation/proof | Coverage |
|---|---|---|
| US1.1–US1.8 | T006/T011/T018/T037–T043 | 8/8; selection-only locale switch covered by T043. |
| US2.1–US2.13 | T012–T021/T026–T033/T046–T057/T052B/T057B/T063–T065 | 13/13; action input boundaries, independent ticks, replay, changed terms, auth failure and production block explicit. |
| US3.1–US3.4 | T024–T034/T034A/T061 | 4/4; refusal navigation matches the owner-approved 005 boundary. |
| US4.1–US4.5 | T021/T041/T043/T047/T048/T057/T057B/T060/T062 | 5/5; actual language switches and isolated DST process/clock specified. |

All eleven edge-case bullets have planned coverage: stale selection (T033/T057/T057B), retry (T032/T053), forged identity (T033/T053), missing settings (T019/T053), repeated edits (T054/T057), missing consent (T019/T053), pending review (T019/T061), pre-006 expiry (T063/T065 release block), missing public content (T042/T043), contact-match signup (T055/T057B), and suspension (T063/T065 deferred source decision).

## Constrained-field coverage

All **72 canonical fields** have exact data-model.md → Entity.field citations in implementing tasks: professional_accounts **11**, bookings **37**, booking_attempts **12**, booking_continuations **12**. No unresolved field citation or task-stated constraint mismatch was found. Grouped cells enumerate fields sharing one canonical row/task; no guessed aliases are counted. JSON offer tuple contents are constraints of booking_attempts.offers, not additional independent SQL columns.

| Field(s) | Canonical location | Implementing task | Coverage / consistency |
|---|---|---|---|
| `professional_accounts.account_id` | data-model.md:20 | T011 | Existing PK/FK reused; cited exactly. |
| `professional_accounts.handle` | data-model.md:24 | T011 | Exact citation; consistent. |
| `professional_accounts.bio` | data-model.md:25 | T011 | Exact citation; consistent. |
| `professional_accounts.gender` | data-model.md:26 | T011 | Exact citation; consistent. |
| `professional_accounts.price_individual_minor`, `professional_accounts.price_couple_minor` | data-model.md:27 | T011 | Exact citation; consistent. |
| `professional_accounts.hold_hours` | data-model.md:28 | T011 | Exact citation; consistent. |
| `professional_accounts.accepts_short_notice` | data-model.md:29 | T011 | Exact citation; consistent. |
| `professional_accounts.policy_ar`, `professional_accounts.policy_en` | data-model.md:30 | T011 | Exact citation; consistent. |
| `professional_accounts.booking_terms_revision` | data-model.md:31 | T011 | Exact citation; consistent. |
| `bookings.id` | data-model.md:39 | T012 | Exact citation; consistent. |
| `bookings.reference` | data-model.md:40 | T012 | Exact citation; consistent. |
| `bookings.slot_id`, `bookings.professional_id` | data-model.md:41 | T012 | Exact citation; consistent. |
| `bookings.original_slot_id` | data-model.md:42 | T012 | Exact citation; consistent. |
| `bookings.client_account_id` | data-model.md:43 | T012 | Exact citation; consistent. |
| `bookings.client_name`, `bookings.client_email`, `bookings.client_mobile` | data-model.md:44 | T012 | Exact citation; consistent. |
| `bookings.session_type` | data-model.md:45 | T012 | Exact citation; consistent. |
| `bookings.price_minor` | data-model.md:46 | T012 | Exact citation; consistent. |
| `bookings.policy_snapshot`, `bookings.policy_language`, `bookings.policy_accepted_at` | data-model.md:47 | T012 | Exact citation; consistent. |
| `bookings.mandatory_floor_snapshot`, `bookings.terms_revision` | data-model.md:48 | T012 | Exact citation; consistent. |
| `bookings.data_consent_snapshot`, `bookings.data_consent_version`, `bookings.data_consent_language`, `bookings.data_consent_accepted_at` | data-model.md:49 | T012 | Exact citation; consistent. |
| `bookings.notes` | data-model.md:50 | T012 | Exact citation; consistent. |
| `bookings.status` | data-model.md:51 | T012 | Exact citation; consistent. |
| `bookings.notice_class` | data-model.md:52 | T012 | Exact citation; consistent. |
| `bookings.hold_hours_snapshot` | data-model.md:53 | T012 | Exact citation; consistent. |
| `bookings.created_at`, `bookings.updated_at` | data-model.md:54 | T012 | Exact citation; consistent. |
| `bookings.configured_hold_expires_at` | data-model.md:55 | T012 | Exact citation; consistent. |
| `bookings.upload_cutoff_at` | data-model.md:56 | T012 | Exact citation; consistent. |
| `bookings.standard_review_deadline_at` | data-model.md:57 | T012 | Exact citation; consistent. |
| `bookings.receipt_uploaded_at`, `bookings.review_due_at`, `bookings.escalate_at` | data-model.md:58 | T012 | Exact citation; consistent. |
| `bookings.session_starts_at_snapshot`, `bookings.duration_minutes_snapshot` | data-model.md:59 | T012 | Exact citation; consistent. |
| `bookings.session_link` | data-model.md:60 | T012 | Exact citation; consistent. |
| `bookings.version` | data-model.md:61 | T012 | Exact citation; consistent. |
| `bookings.attempt_id` | data-model.md:62 | T012 | Exact citation; consistent. |
| `booking_attempts.id` | data-model.md:74 | T013 | Exact citation; consistent. |
| `booking_attempts.capability_hash` | data-model.md:75 | T013 | Exact citation; consistent. |
| `booking_attempts.professional_id` | data-model.md:76 | T013 | Exact citation; consistent. |
| `booking_attempts.slot_id` | data-model.md:77 | T013 | Exact citation; consistent. |
| `booking_attempts.original_slot_id` | data-model.md:78 | T013 | Exact citation; consistent. |
| `booking_attempts.initiating_client_account_id` | data-model.md:79 | T013 | Exact citation; consistent. |
| `booking_attempts.locale` | data-model.md:80 | T013 | Exact citation; consistent. |
| `booking_attempts.offers` | data-model.md:81 | T013 | Exact citation; consistent. |
| `booking_attempts.current_offer_id` | data-model.md:82 | T013 | Exact citation; consistent. |
| `booking_attempts.input_fingerprint` | data-model.md:83 | T013 | Exact citation; consistent. |
| `booking_attempts.created_at` | data-model.md:84 | T013 | Exact citation; consistent. |
| `booking_attempts.updated_at` | data-model.md:85 | T013 | Exact citation; consistent. |
| `booking_continuations.id` | data-model.md:95 | T013 | Exact citation; consistent. |
| `booking_continuations.secret_hash` | data-model.md:96 | T013 | Exact citation; consistent. |
| `booking_continuations.attempt_id` | data-model.md:97 | T013 | Exact citation; consistent. |
| `booking_continuations.booking_id` | data-model.md:98 | T013 | Exact citation; consistent. |
| `booking_continuations.locale` | data-model.md:99 | T013 | Exact citation; consistent. |
| `booking_continuations.signup_account_id` | data-model.md:100 | T013 | Exact citation; consistent. |
| `booking_continuations.confirmation_token_id` | data-model.md:101 | T013 | Exact citation; consistent. |
| `booking_continuations.state` | data-model.md:102 | T013 | Exact citation; consistent. |
| `booking_continuations.confirmation_consumed_at` | data-model.md:103 | T013 | Exact citation; consistent. |
| `booking_continuations.created_at` | data-model.md:104 | T013 | Exact citation; consistent. |
| `booking_continuations.updated_at` | data-model.md:105 | T013 | Exact citation; consistent. |
| `booking_continuations.consumed_at` | data-model.md:106 | T013 | Exact citation; consistent. |

The new attempt/continuation tables specify types, nullability, FK deletion behaviour and exact constrained names before T013. Offer tuples remain immutable across refresh IDs. Signup-account SET NULL preserves the guest continuation under the existing unconfirmed-account cleanup; it does not introduce a new retention period. Existing booking/client-history deletion policy remains an explicit owner release decision.

## Constitution alignment

No unresolved conflict with constitution 1.0.1 is identified in the revised plan:

- I–II: optional professional-only gender, no client gender, neutral translated copy, both locales and all three widths.
- III–IV: integer piastres, injected UTC instants/IANA Cairo, immutable snapshots, parent-gated booking/closure/day-off writers and confirmed entitlement. No ledger accrual on hold.
- V–VI: server authority and allowlisted reads; one shared rule definition with scheduled removal of inherited protection/limit copies and delegation checks. Database constraints/atomic predicates remain persistence defences.
- VII–VIII: existing tokens/controls, frozen references, keyboard/labels/focus/44px/axe and unsupported-pattern owner gate.
- IX–X: explicit targeted tests and owner review at every checkpoint; no new business/retention policy or 006 runtime scope invented. Final full check retains CLAUDE.md's regression exception.

## Ordering, isolation and unmapped tasks

**80 unique tasks**, all original T001–T068 retained plus 12 suffixed tasks. Stage counts: 0 **7**, 1A **5**, 1B **7**, 1C **9**, 2A **5**, 2B **11**, 3 **9**, 4A **9**, 4B **9**, 5 **9**. T006 alone is checked as an approved owner vocabulary decision; no implementation task is completed.

No unmapped tasks: setup/guard tasks support safe verification; schema/rules support multiple requirements; numbered journey tasks map above; suffixed tasks split schema integration, copy, tests or commit/review gates; remaining tasks record owner/release decisions. T007 is a standing prohibition, not migration permission.

T008 is inert until T009/T010's offline gate. 1B schema proof does not require unfinished lifecycle/repository code; T020B integrates pure lifecycle decisions in 1C and T033 verifies actual repository clock writes in 2B. Reviews follow their commits. 2A cannot claim B-02 fixed. 4A tests guest/already verified clients; continuation/auth proof follows in 4B. Parallel markers never cross review boundaries or share edited files/fixtures. The DST browser process/clock is exclusive; T061 may overlap only without sharing that process/clock.

## Metrics

- Total requirements: **30** (20 FR + 10 SC).
- Requirements with planned task coverage: **30/30, 100%**.
- Numbered user-story scenarios with planned coverage: **30/30**.
- Total tasks: **80**, unique; missing original IDs: **0**.
- Canonical field citations: **72/72**, unresolved citations: **0**; constraint mismatches: **0**.
- Ambiguity findings: **0**. Duplication findings: **0**. Critical findings: **0**.
- Runtime tests executed: **0**. Connected operations: **0**. Implementation fixes verified: **0**.

## Next actions and owner decisions

No new owner decision is required for these documentation fixes. F08/F14/F15 and T006 are settled by the owner's 2026-12-27 instructions. Existing gates remain:

1. Before any future connected implementation test: approve/configure the local target, reviewed migration manifest and isolated auth/storage/mail setup under T001–T005. Keep credentials only in .env.local; do not paste secrets.
2. Before production release: approve draft bilingual/consent wording and retention/deletion rules, schedule real settings screens and complete 006, including notifications/status/review/expiry. Production remains disabled until those prerequisites are met.
3. Suspension and the existing force-confirm/commission/billing-source conflicts remain decisions for their owning future slices. B-06 remains open in the backlog. Any real-project access still needs a fresh explicit yes at that moment.

Only after separate owner authorisation, use /speckit-implement for **Stage 1A only**, then its targeted proof, commit and STOP. This request authorises no implementation. No remediation edits are proposed from this zero-finding analysis; no automatic follow-up is started.
