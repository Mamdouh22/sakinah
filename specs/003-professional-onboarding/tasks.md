# Tasks: Professional Onboarding and Approval

**Input**: Design documents in `specs/003-professional-onboarding/`: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md), [owner-setup.md](owner-setup.md), [design-system-gaps.md](design-system-gaps.md)

**Tests**: INCLUDED. The spec requires them (FR-036: rules proven by tests that need no user interface, plus Chromium end-to-end flows). Test tasks come before the code they prove and must fail first.

**Owner decisions applied (2026-12-13)**: (1) the slice 002 amendment is approved and is **Stage 1**, run first; (2) application documents are **4 MB** (4 194 304 bytes) each and go **through our own server**, one file per request; no pre-signed direct upload; (3) the storage deletion queue and the hourly `pg_cron` + `pg_net` job are approved; (4) while an application needs more information the applicant may edit **name, application details and documents** only; **email and mobile are not editable**.

## Format: `- [ ] T### [P?] [Story?] Description with file path`

- **[P]**: can run in parallel (different files, no unfinished dependency).
- **[USn]**: the user story of [spec.md](spec.md). Stage 1, Stage 2 and the final stage's checks carry no story label.
- Task ids `A-01` to `A-11` from [plan.md](plan.md) are kept in the text of T001 to T011 so the two documents match.
- **Constraint citations**: a task that implements a constrained field cites it as `data-model.md` `Entity.field`. The canonical rule is there; tasks do not repeat it.

## Stages and the stop rule

CLAUDE.md: **stop after each implementation stage and wait for the owner's review; commit after each stage.** Each stage ends with a **STOP** task. Stages map to phases like this:

| Stage | Phase | Contents |
|-------|-------|----------|
| 1 | Phase 1 | Slice 002 amendment (A-01 to A-11) |
| 2 | Phase 2 | Data and rules, no screens |
| 3 | Phase 3 (US1) | Apply |
| 4 | Phase 4 (US3, US6 owner access) | Applicant side and the document link |
| 5 | Phase 5 (US2) | Admin review |
| 6 | Phase 6 (US5) | Notifications |
| 7 | Phase 7 (US4, US6, US7) | Cleanup, badge, finish |

## Testing rule (CLAUDE.md)

Day to day run only **unit tests and the Chromium project**, and only the tests related to the change (`npx vitest run <paths>`, `npx playwright test <file> --project=chromium` or `--project=chromium-multi-role`). Firefox and WebKit run once, before release, or when the owner asks. Any e2e spec that signs in as more than one role is added to `MULTI_ROLE_SPECS` in `playwright.config.ts`.

---

## Phase 1: Stage 1, Slice 002 amendment (blocks everything)

**Purpose**: Slice 002 assumed exactly three roles. Add `applicant` and `rejected` to its account status handling, sign-in landing logic and access guards. After this stage client, professional and admin behave exactly as before; an applicant or rejected account (made by a test helper) signs in to a placeholder "application under review" page and is refused everywhere else.

**Owner first**: approval of A-01 is **given** (2026-12-13).

- [x] T001 A-01 Owner approves the slice 002 amendment. Approved 2026-12-13 in the owner's decision 1; nothing to build. Record the approval in the Stage 1 commit message.
- [x] T002 A-02 Add migration `drizzle/0004_account_status_values.sql` containing only `ALTER TYPE account_role ADD VALUE 'applicant'` and `... ADD VALUE 'rejected'`, and use neither value anywhere else in that file or in `0005`/`0006` as a literal default or index predicate (research R-01). Add the two values to the Drizzle `account_role` enum in `src/lib/db/schema.ts`. Check the PGlite harness in `tests/unit/db/harness.ts` applies the file.
- [x] T003 A-03 Account status handling in `src/lib/auth/roles.ts`: `ROLES` becomes `client`, `applicant`, `rejected`, `professional`, `admin`; add pure `isApplicantStage(role)` (applicant or rejected); keep `isRole`. Run `npm run typecheck` and fix every `Record<Role, …>` the compiler lists (depends on T002).
- [x] T004 A-04 Sign-in landing logic in `src/lib/auth/landing.ts`: `landingPathFor("applicant")` and `("rejected")` return `/application`; `AREA_SEGMENT` gets `application` for both. Confirm `safeNextPath` in `src/lib/auth/redirects.ts` honours a `next` inside `/application` for those two statuses and for nobody else (depends on T003).
- [x] T005 A-05 Access guards in `src/lib/auth/guards.ts` and `src/lib/auth/guard-rules.ts`: with T004 `decideAccess` sends an applicant or rejected account that opens `/pro/…`, `/client/…` or `/admin/…` to `/application`, and a client, professional or admin that opens `/application` to their own landing. Add `requireProfessionalArea(path)` = `requireRole(["professional"], path)` (FR-020) and replace every direct `requireRole(["professional"], …)` call in the pages under `src/app/[locale]/(professional)/` with it (depends on T004).
- [x] T006 [P] A-06 Add `application` to the area test in `src/proxy.ts` and to `AREA_PATHS` in `next.config.ts` (no-store). Also add `/apply` and `/api/uploads` to the no-store paths now so Stage 3 does not reopen the file.
- [x] T007 A-07 Create the `(application)` route group in `src/app/[locale]/(application)/`: `layout.tsx` (minimal shell, gap G44 as the admin shell: logo, name, language switcher, sign-out) and `application/page.tsx` showing the under-review text from the translation files. The page calls `requireRole(["applicant","rejected"], "/application")` itself and never renders an error or a blank page, including when the account has no application row. Add the keys to `messages/ar.json` and `messages/en.json` (namespace `application`, gender-neutral, **one working day**, never "two"). Depends on T005.
- [x] T008 [P] A-08 Extend `TestRole` in `tests/e2e/support/accounts.ts` with `applicant` and `rejected` (profile row written directly; no public screen can create them). Update `tests/unit/e2e-support/accounts.test.ts`.
- [x] T009 [P] A-09 Unit tests: `tests/unit/auth/guards.test.ts` matrix of 5 statuses × 4 areas for `decideAccess`; `landingPathFor` and `AREA_SEGMENT` cover every status; `safeNextPath` for the two new statuses in `tests/unit/auth/redirects.test.ts`; update the source scan in `tests/unit/auth/roles.test.ts` so the only files allowed to write a role are listed by name (`sign-up` → client, the apply and reapply cores → applicant, the review core → professional or rejected, `create-admin` → admin). Write them to fail before T003 to T005.
- [x] T010 A-10 Extend `tests/e2e/auth-roles.spec.ts` (already in `MULTI_ROLE_SPECS`) with an applicant and a rejected account: sign-in lands on `/application` in Arabic and English; typing `/pro/calendar`, `/client/history` and `/admin` lands back on `/application`; a signed-out visitor to `/application` goes to sign-in with `next`. Chromium only (depends on T007, T008).
- [x] T011 [P] A-11 Slice 002 documents: add an "Amended by slice 003" note and the new rows to `specs/002-accounts-sign-in/data-model.md` (role enum), `specs/002-accounts-sign-in/contracts/routes-and-guards.md` (landing and guard tables, copied from [contracts/routes-and-guards.md](contracts/routes-and-guards.md)) and `specs/002-accounts-sign-in/spec.md` FR-027.
- [x] T012 **STOP, Stage 1 done.** Run `npm run check`, `npx vitest run tests/unit/auth tests/unit/e2e-support`, `npx playwright test tests/e2e/auth-roles.spec.ts --project=chromium-multi-role`. Hand check: client, professional and admin land as before; applicant and rejected land on `/application` and cannot open another area. Commit "stage 1: slice 002 amendment". Wait for the owner's review.

**Checkpoint**: Stage 1 accepted. Do not start Phase 2 before the owner says so.

---

## Phase 2: Stage 2, Data and rules (Foundational, blocks all stories)

**Purpose**: migrations, schema, the pure rule modules, the shared validation rules and translations, repository tests. No screens.

**Owner first**: approve the Q3 field limits (years 0 to 60, 1 to 5 specialties, 1 identity document, up to 5 certificates, reason 10 to 500) to be written into `brief.md` by the owner (plan, Follow-ups). Until then the spec's recommended limits are used.

### Tests first (must fail before the code)

- [x] T013 [P] `tests/unit/onboarding/status.test.ts`: every allowed move and every refused move of the application state machine ([data-model.md](data-model.md) "State changes in one place", research R-03).
- [x] T014 [P] `tests/unit/onboarding/badge.test.ts`: `hasVerificationBadge` true only with licence number entered, approving licence check ticked, not suspended, licence not revoked; false for no number, unticked check, suspended, revoked (FR-022a, FR-022b).
- [x] T015 [P] `tests/unit/onboarding/file-check.test.ts`: empty, exactly 4 194 304 bytes passes, one byte over fails with size, renamed file fails whatever its name or declared type, JPG/PNG/PDF magic bytes, encrypted PDF, PDF with no page object (`file.empty`, `file.tooLarge`, `file.wrongType`, `file.unreadable`).
- [x] T016 [P] `tests/unit/onboarding/documents-access.test.ts`: admin allowed for current and replaced documents; owner (applicant or rejected) allowed for own current documents only; client, other applicant, professional and signed-out refused; refusal and "missing" are the same result.
- [x] T017 [P] `tests/unit/validation/onboarding-rules.test.ts`: name over 100 characters gives `name.tooLong` (exactly 100 passes; applies to the shared name rule, so sign-up too; add the case to `tests/unit/validation/rules.test.ts` as well); licence number (empty valid, pattern, digit conversion, upper case), years, specialties (1 to 5, only listed codes, no free text), professional type (therapist only), reason, certificates count, file rules, each with both-language messages.

### Implementation

- [x] T018 [P] Create `src/lib/onboarding/specialties.ts` with the eight codes in the order of FR-002a, and add the `specialties` namespace (both names per code) to `messages/ar.json` and `messages/en.json` using the provisional list in the spec.
- [x] T019 [P] Create `src/lib/onboarding/status.ts`: pure application state machine (`awaiting_email`, `under_review`, `needs_info`, `rejected`, `approved`) and allowed moves; cite `data-model.md` `professional_applications.status`. Makes T013 pass.
- [x] T020 [P] Create `src/lib/onboarding/badge.ts` with pure `hasVerificationBadge(state)`; cite `data-model.md` `professional_accounts.suspended_at`, `professional_accounts.licence_revoked_at`, `review_decisions.licence_check`, `application_versions.licence_number`. Makes T014 pass.
- [x] T021 [P] Create `src/lib/onboarding/file-check.ts`: sniff real content (about 40 lines of our own code, no package, research R-10), PDF `/Encrypt` and page-object text scan, one exported constant `MAX_DOCUMENT_BYTES = 4_194_304`; cite `data-model.md` `application_documents.content_type` and `application_documents.size_bytes`. Makes T015 pass.
- [x] T022 [P] Create `src/lib/onboarding/documents-access.ts` with pure `authoriseDocumentAccess(account, document)` and the constant `DOCUMENT_LINK_SECONDS = 60`. Makes T016 pass.
- [x] T023 Add the maximum of 100 characters to the existing shared name rule in `src/lib/validation/rules/name.ts` with a new code `name.tooLong` in `codes.ts` (cite `data-model.md` `application_versions.full_name`; this narrowly amends slice 002's sign-up name rule, which had no maximum; tell the owner in the Stage 2 report). Add the new rules to the shared validation module `src/lib/validation` (new files under `rules/`, codes in `codes.ts`, registration in `index.ts`, a sibling `validateFile`, limits in one constants file): licence, years, specialties, professional type, reason, identity document, certificates, file kind/size/content. Cite `data-model.md` `application_versions.licence_number`, `application_versions.years_of_experience`, `application_versions.specialty_codes`, `professional_applications.professional_type`, `review_decisions.reason`, `application_documents.size_bytes`. No rule is defined outside this module (FR-005). Makes T017 pass (depends on T018, T021).
- [x] T024 Add the validation message keys for every new code in both languages to `messages/ar.json` and `messages/en.json` (namespace `validation`); run `npm run check:translations`. Messages name what to fix, are gender-neutral, and the size message shows the 4 MB limit (depends on T023).
- [x] T025 Add the enums and the `professional_applications` and `application_versions` tables to `src/lib/db/schema.ts`; cite `data-model.md` `professional_applications.account_id`, `professional_applications.professional_type`, `professional_applications.status`, `professional_applications.current_version`, `professional_applications.reviewable_at`, `professional_applications.decided_at`, `application_versions.full_name`, `application_versions.years_of_experience`, `application_versions.specialty_codes`, `application_versions.licence_number`, `application_versions.terms_accepted_at`, `application_versions.submitted_at` (depends on T002).
- [x] T026 Add the `application_documents`, `review_decisions` and `professional_accounts` tables to `src/lib/db/schema.ts`; cite `data-model.md` `application_documents.kind`, `application_documents.storage_path`, `application_documents.content_type`, `application_documents.size_bytes`, `application_documents.added_in_version`, `application_documents.removed_in_version`, `review_decisions.application_id`, `review_decisions.version_no`, `review_decisions.decision`, `review_decisions.reason`, `review_decisions.identity_check`, `review_decisions.licence_check`, `review_decisions.decided_by`, `review_decisions.decided_at`, `professional_accounts.approval_decision_id`, `professional_accounts.suspended_at`, `professional_accounts.licence_revoked_at` (depends on T025).
- [x] T027 Add the `pending_uploads`, `notification_records` and `storage_deletions` tables to `src/lib/db/schema.ts`; cite `data-model.md` `pending_uploads.application_id`, `pending_uploads.account_id`, `pending_uploads.kind`, `pending_uploads.content_type`, `pending_uploads.size_bytes`, `pending_uploads.expires_at`, `pending_uploads.claimed_at`, `notification_records.event`, `notification_records.application_id`, `notification_records.version_no`, `notification_records.status`, `notification_records.failure_code`, `notification_records.language`, `storage_deletions.storage_path`, `storage_deletions.attempts`. There is **no `upload_slots` table** (owner decision 2: files go through our server) (depends on T026).
- [x] T028 Generate `drizzle/0005_onboarding_tables.sql` with the project's drizzle-kit command and read it before accepting it; it must not use the `applicant`/`rejected` values (depends on T027).
- [x] T029 Write `drizzle/0006_onboarding_constraints_rls.sql` by hand: check constraints and the partial unique indexes of [data-model.md](data-model.md) (one open application per account, one current identity document per application, unique decision per application version, unique notification per event, unique `storage_path`), the `(status, reviewable_at)` and `account_id` indexes, the `BEFORE UPDATE` trigger that refuses any edit of `review_decisions`, the delete trigger on `application_documents` that copies `storage_path` into `storage_deletions` (also for cascaded deletes), and row security **on with no policies** for all eight new tables. Cite `data-model.md` `professional_applications.account_id` (open-application index and `account_id` index), `application_versions.full_name`, `application_versions.years_of_experience`, `application_versions.specialty_codes`, `application_versions.licence_number`, `application_documents.content_type`, `application_documents.size_bytes`, `review_decisions.application_id`, `review_decisions.version_no` (unique together), `review_decisions.decided_at`, `review_decisions.reason`, `review_decisions.identity_check`, `notification_records.application_id`, `notification_records.version_no` (unique with `event`), `pending_uploads.application_id`, `pending_uploads.account_id`, `pending_uploads.size_bytes` (depends on T028).
- [x] T030 [P] Add the three new rate-limit rows to `src/lib/rate-limit/policy.ts`: `apply_origin`, `apply_clash_origin`, `upload_origin` (research R-11); update `tests/unit/auth/rate-limit-policy.test.ts`.
- [x] T031 [P] Add `ADMIN_NOTIFICATION_EMAIL` and `INTERNAL_JOB_SECRET` to `src/lib/env.ts` (server only, validated) and placeholders only to `.env.example`; update `tests/unit/auth/env.test.ts`. Never write a real value anywhere git tracks.
- [x] T032 [P] Create `src/lib/onboarding/storage.ts` with the `DocumentStorage` interface (put, get bytes, signed link for 60 seconds, delete) and an in-memory fake for tests. The Supabase implementation comes in Stage 3 (T043).

### Repository and database tests (PGlite, using `tests/unit/db/harness.ts`)

- [x] T033 Create `tests/unit/onboarding/schema-constraints.test.ts`: a second open application per account is refused; a second current identity document is refused; a second decision for one application version is refused; a decision cannot be updated; approval without identity check is refused by the database check; a reason outside the length rule on a non-approve decision is refused; deleting a document row (and a cascaded account delete) queues its path in `storage_deletions`; all eight tables have row security on with no policies (depends on T029).
- [x] T034 Create `tests/unit/onboarding/roles-written-once.test.ts`: source scan listing by name the only files allowed to write each role value (`approveApplication` → professional, the reject function → rejected, apply and reapply cores → applicant), failing on any other file; also fails if application code deletes a decision (research R-02, R-07). Extend slice 002's scan in `tests/unit/auth/roles.test.ts` rather than duplicating it.
- [x] T035 **STOP, Stage 2 done.** Run `npm run check:translations`, `npm run typecheck`, `npx vitest run tests/unit/onboarding tests/unit/validation tests/unit/db tests/unit/auth`. Apply migrations to the local test database with `npm run db:migrate`. Commit "stage 2: data and rules". Wait for the owner's review.

**Checkpoint**: foundation ready; user story phases may begin, in stage order.

---

## Phase 3: User Story 1 - Apply as a professional (Priority: P1) 🎯 MVP, Stage 3

**Goal**: A visitor submits the professional application at `/apply`; an `applicant` account with one `awaiting_email` application exists, documents are in private storage, and the application becomes reviewable only after the email is confirmed.

**Independent Test**: Submit a complete application in Arabic and English. Confirm an `applicant` account (not client, not professional), the stored application and private documents, and that the application is not reviewable until the email is confirmed (quickstart flows 1, 2, 3, 10).

**Owner first**: approve gaps G40 to G42 (form layout, specialty picker, file list), **G44** (applicant shell; already built in Stage 1 by T007 as a proposal, so this approval confirms it and any change is rework of T007's layout) and **G45** (info alert, used by T053), and record their values in the theme file before T050 to T053. Owner-setup steps 1 (create the bucket with a **4 MB** limit) and 3 (key check). The upload-path decision is already made (4 MB through our server).

### Tests for User Story 1 (write first, they must fail)

- [x] T036 [P] [US1] `tests/unit/onboarding/pending-uploads.test.ts` (PGlite): record, claim once, claim after expiry refused, claim with a different `applicationId` refused, claim by a different account refused, sweep removes unclaimed expired rows and queues their files.
- [x] T037 [P] [US1] `tests/unit/onboarding/uploads-route.test.ts` (fake storage): a good JPG, PNG and PDF are stored and a pending row returned; a renamed file, an empty file, an unreadable PDF and a file one byte over 4 MB are refused and **nothing is stored**; a 4th-and-over certificate and a second identity document are refused; the rate limit answers `auth.paused`; a signed-in account in a status that may not upload is refused; the response contains no path, address or file name.
- [x] T038 [P] [US1] `tests/unit/onboarding/apply.test.ts` (PGlite, fake storage): valid submit makes role `applicant`, one `awaiting_email` application, version 1, document rows, terms time; no professional role; non-therapist type refused; no free-text specialty; extra fields such as `role` or `status` are ignored; email or mobile clash creates nothing and gives the slice 002 message; a failure after the Supabase user exists deletes it, queues the files and leaves nothing (scenario 12); a signed-in request is refused with `apply.alreadySignedIn`; a client cannot apply (FR-007).
- [x] T039 [P] [US1] `tests/unit/onboarding/confirm-hook.test.ts` (PGlite): confirming moves `awaiting_email` to `under_review`, sets `reviewable_at`, is idempotent, does nothing for an account with no application, so client confirmation is unchanged (research R-08).
- [x] T040 [P] [US1] `tests/e2e/onboarding-apply.spec.ts` (Chromium, single role): apply in Arabic and English, bad-file messages under the field, client sees the "cannot apply" panel, signed-in applicant is redirected, "check your email" screen appears. Add `playwright.config.ts` changes only if a second role signs in.

### Implementation for User Story 1

- [x] T041 [US1] Add the `apply` namespace to `messages/ar.json` and `messages/en.json`: form labels, section headings, hints (the file hint says 4 MB), file states, client-cannot-apply panel, errors. Gender-neutral, Western digits, no "two working days".
- [x] T042 [US1] Create `src/lib/onboarding/pending-uploads.ts`: record, atomically claim, and list for sweep; cite `data-model.md` `pending_uploads.application_id`, `pending_uploads.account_id`, `pending_uploads.expires_at`, `pending_uploads.claimed_at`, `pending_uploads.content_type`, `pending_uploads.size_bytes`. Makes T036 pass.
- [x] T043 [US1] Add the Supabase implementation of `DocumentStorage` to `src/lib/onboarding/storage.ts` (server only; private bucket `application-documents`, 60-second signed link; the key never leaves the server). Never log a path or address (depends on owner-setup steps 1 and 3).
- [x] T044 [US1] Create `src/app/api/uploads/route.ts`: `POST`, one file per request as `multipart/form-data`, JSON only, `Cache-Control: no-store`; steps and codes exactly as in [contracts/application-actions.md](contracts/application-actions.md) "Upload one file"; checks size and real content on the bytes received; stores at `applications/<applicationId>/<uploadId>`; returns the id and nothing else. Makes T037 pass (depends on T042, T043).
- [x] T045 [US1] Create `src/lib/onboarding/applications-repo.ts` (first part): the transaction that creates the profile row with role `applicant`, the application (`awaiting_email`), version 1, the document rows and `terms_accepted_at`; plus `makeReviewable(accountId)` (idempotent, one transaction, writes `reviewable_at`). Cite `data-model.md` `professional_applications.status`, `professional_applications.reviewable_at`, `application_versions.terms_accepted_at`, `application_documents.added_in_version`.
- [x] T046 [US1] Create `src/lib/onboarding/apply.ts`: the apply core with injected dependencies, reading **named fields only** (no role or status), steps 1 to 7 of `submitApplication` in [contracts/application-actions.md](contracts/application-actions.md), with the compensation of "On any failure after step 4". Makes T038 pass (depends on T042, T045).
- [x] T047 [US1] Create `src/lib/onboarding/deps.ts` (wires the real dependencies) and `src/lib/onboarding/actions.ts` with the `submitApplication` server action.
- [x] T048 [US1] Add the confirm-email hook: `confirmEmailCore` in `src/lib/auth/confirm-email.ts` gains one injected step `afterConfirmed(accountId)` that calls `makeReviewable`; wire it in `src/lib/auth/deps.ts`. Client confirmation stays unchanged. Makes T039 pass (depends on T045).
- [x] T049 [P] [US1] Record the approved G40 to G42, G44 and G45 values in the theme file (`src/theme/`, tokens only, matching `design-system/`); no colour is hard-coded anywhere.
- [x] T050 [P] [US1] Create `src/components/onboarding/SpecialtyPicker.tsx` (gap G41: checkable chips from the fixed list, `role="group"` with legend, "n of 5" counter, 44px targets, no typing) from the design system's Checkbox pattern.
- [x] T051 [P] [US1] Create `src/components/onboarding/DocumentsField.tsx` (gap G42: list mode of `FileUpload`, one row per file with name, size, state, remove button and inline error through `aria-live`; identity exactly one, certificates up to five). It sends **each file in its own request** to `/api/uploads` as soon as it is chosen, shows the server's error under the row, keeps the typed text if a request fails, and holds only upload ids for the submit.
- [x] T052 [US1] Create `src/components/onboarding/ApplyForm.tsx` (gap G40 layout at 360, 768, 1280 in both directions; account fields, professional type with `therapist` only, specialties, years, optional licence number, documents, terms tick) using the shared validation module and the shared messages; submits only fields and upload ids (depends on T050, T051).
- [x] T053 [US1] Create `src/app/[locale]/(auth)/apply/page.tsx`: signed out shows the form; client sees the info panel (gap G45, no conversion offered); applicant, rejected, professional and admin are redirected to their landing path (FR-007a). After a successful submit go to the existing `/sign-up/check-email` screen. Sign-up (`/sign-up`) stays unchanged (depends on T052).
- [x] T054 [US1] Run T036 to T039 and `npx playwright test tests/e2e/onboarding-apply.spec.ts --project=chromium`; fix until green. Check by hand at 360, 768 and 1280 in `/` and `/en` that there is no horizontal scroll.
- [x] T055 **STOP, Stage 3 done.** Commit "stage 3: apply". Tell the owner what to check by hand (quickstart flows 1, 2, 3, 10). **Known, accepted gap (owner, 2026-12-13):** the automatic hourly file sweep is not built until Stage 7 (T102, T103). Between Stage 3 and Stage 7, unclaimed uploads and the files of a failed or purged application stay queued (`pending_uploads`, `storage_deletions`) and are **not** removed within about an hour; they wait for the Stage 7 job. This is accepted during development only; tell the owner in the Stage 3 report. Wait for the owner's review.

**Checkpoint**: User Story 1 works on its own.

---

## Phase 4: User Story 3 - Applicant follows and acts on the outcome (Priority: P1), and owner document access (User Story 6, part), Stage 4

**Goal**: A signed-in applicant or rejected account sees the real status page for each state, can update after "needs more information" (name, application details, documents; **not email or mobile**), can apply again after rejection, and can open their own current documents through short-lived links.

**Independent Test**: Take one application through each outcome (the outcomes are set directly in the database in this stage, since the admin screens come in Stage 5). At each, sign in as the applicant and confirm the screen, the stored reason and the available action (quickstart flows 4, 5, part of 6 and 8).

**Owner first**: approve gaps **G43** (status panels) and **G48** (document viewer link, used by T070 in this stage) and record them in the theme file. G44 and G45 were approved before Stage 3.

### Tests for User Story 3 and the document link (write first)

- [x] T056 [P] [US3] `tests/unit/onboarding/application-page.test.ts` (PGlite): each status gives the right panel; no application row gives the neutral under-review text; `awaiting_email` runs `makeReviewable` once and is idempotent; the page names the professional by type; never an error or blank.
- [x] T057 [P] [US3] `tests/unit/onboarding/resubmit.test.ts` (PGlite, fake storage): only role `applicant` with latest application `needs_info` and the same `applicationId` may resubmit; under review gives `application.notEditable`; adds version n+1, sets `removed_in_version` on replaced documents and keeps their files, status back to `under_review`, the earlier decision and message stay; **a request that carries an email or mobile field changes neither** (owner decision 4).
- [x] T058 [P] [US3] `tests/unit/onboarding/reapply.test.ts` (PGlite): only role `rejected` with no open application; creates a new application reviewable at once, role back to `applicant`; no waiting time and no attempt limit over many attempts; earlier applications and reasons stay; a professional, client or admin is refused (FR-025).
- [x] T059 [P] [US6] `tests/unit/onboarding/documents-route.test.ts` (fake storage): owner gets a 302 to a 60-second address with `Cache-Control: no-store` and `Referrer-Policy: no-referrer`; a visitor, a client, another applicant and a professional get the **same 404 as a missing id**; a replaced document is not offered to the owner; the link life constant is used; the logger is fed a path and an address and redacts both.
- [x] T060 [P] [US3] `tests/e2e/onboarding-applicant.spec.ts` (Chromium, `MULTI_ROLE_SPECS` if it signs in as a second role): under-review page shows date received, one working day and the notified email; needs-info page shows the message and the update form with **no email or mobile field**; rejected page shows the reason and reapply; sign in on a second browser context shows the same page; the Stage 1 gate still holds.

### Implementation

- [x] T061 [P] [US3] Record the approved G43 and G48 values in the theme file; no new colour outside tokens.
- [x] T062 [US3] Extend the `application` namespace in `messages/ar.json` and `messages/en.json`: needs-info and rejected panels, update form, reapply form, "Message from the review team" and "Reason" labels, "Identity document" and "Certificate n" document labels, errors (`application.notEditable`, `file.*`).
- [x] T063 [P] [US3] Create `src/components/onboarding/StatusPanel.tsx` (gap G43: icon, heading, lines, at most one primary action, the quoted block for the admin's text; names the professional by type, gender-neutral).
- [x] T064 [US3] Replace the placeholder in `src/app/[locale]/(application)/application/page.tsx` with the three real panels chosen from the account's latest application; run `makeReviewable` for `awaiting_email` (research R-08 self-heal); the page still calls `requireRole(["applicant","rejected"], "/application")` itself (depends on T062, T063).
- [x] T065 [US3] Create `src/lib/onboarding/resubmit.ts` and the transaction in `src/lib/onboarding/applications-repo.ts` as in `resubmitApplication`, [contracts/application-actions.md](contracts/application-actions.md); the editable fields are exactly name, specialties, years, licence number and documents; cite `data-model.md` `application_versions.specialty_codes`, `application_versions.years_of_experience`, `application_versions.licence_number`, `application_documents.removed_in_version`, `professional_applications.current_version`. Add the server action in `src/lib/onboarding/actions.ts`. Makes T057 pass.
- [x] T066 [US3] Create `src/lib/onboarding/reapply.ts` and its transaction in `applications-repo.ts` as in `reapplyApplication` (application details only; role `rejected` → `applicant`); add the server action. Makes T058 pass.
- [x] T067 [US3] Create `src/app/[locale]/(application)/application/update/page.tsx` (form prefilled; name, application details and documents only; other states redirect to `/application`) reusing `SpecialtyPicker` and `DocumentsField` (depends on T065).
- [x] T068 [US3] Create `src/app/[locale]/(application)/application/reapply/page.tsx` (application details only, account details not asked again) (depends on T066).
- [x] T069 [US6] Create `src/app/api/documents/[documentId]/route.ts` exactly as in [contracts/documents-and-storage.md](contracts/documents-and-storage.md) "Serving a file": `getCurrentAccount` → load → `authoriseDocumentAccess` → same 404 on refusal → 60-second signed address → `302` with `no-store` and `no-referrer`. It does its own authorisation. Make the single logging function in `src/lib/log.ts` redact document ids, paths and addresses. Makes T059 pass (depends on T022, T043).
- [x] T070 [US6] Create `src/components/onboarding/DocumentList.tsx` (gap G48 row: kind label, type, size, "Open" link with `target="_blank"` and `rel="noopener noreferrer"`, no inline preview, "Replaced" tag only in history) and use it on the applicant's status and update pages for **current** documents.
- [x] T071 [US3] Run T056 to T060 and `npx playwright test tests/e2e/onboarding-applicant.spec.ts --project=chromium` (use `chromium-multi-role` if the spec is registered there). Check 360, 768, 1280 in both languages by hand.
- [x] T072 **STOP, Stage 4 done.** Commit "stage 4: applicant side". Tell the owner what to check by hand (quickstart flows 4, 5 and the applicant halves of 6 and 8). Wait for the owner's review.

**Checkpoint**: User Stories 1 and 3 work together.

---

## Phase 5: User Story 2 - The admin reviews and decides (Priority: P1), Stage 5

**Goal**: The admin lists reviewable applications, opens one, views the documents, ticks the checks, and approves, asks for more information, or rejects, in one transaction, exactly once.

**Independent Test**: Submit three applications with confirmed emails; approve one, send one back, reject one with a reason. Each decision, reason, deciding admin and time is stored and visible; only the approved person holds the professional role (quickstart flows 6, 7, 8, 9).

**Owner first**: approve gaps **G46** and **G47** (admin list at 360 and 768, review layout) and record them in the theme file. G48 was approved before Stage 4.

### Tests for User Story 2 (write first)

- [x] T073 [P] [US2] `tests/unit/onboarding/review.test.ts` (PGlite): approve needs the identity check and not the licence check; approve with an entered but unticked licence is allowed; reason required for needs-info and reject (10 to 500); approval writes decision, `approved` status, role `professional`, `professional_accounts` row and `decided_at` **in one transaction** and a **forced failure mid-way changes nothing**; reject sets role `rejected` and keeps the account; needs-info keeps role `applicant`; a second decision on the same version, a stale `versionNo` and an `awaiting_email` application are refused with `review.alreadyDecided` or `review.notReviewable` and the first decision stands; the deciding admin id comes from the session; decisions cannot be edited.
- [x] T074 [P] [US2] `tests/unit/onboarding/admin-queries.test.ts` (PGlite): the list excludes `awaiting_email`, orders under review first and oldest `reviewable_at` first, filters by status, returns **no documents and no licence numbers**; the review query returns details, licence number with the licence type needed, documents (current and replaced), history and the count of earlier rejections; both refuse a non-admin account.
- [x] T075 [P] [US2] Extend `tests/unit/onboarding/documents-route.test.ts` with the admin cases: allowed for current and replaced documents; refused for client, applicant, professional and signed out with the same 404.
- [x] T076 [P] [US2] `tests/e2e/onboarding-review.spec.ts` (Chromium): apply → confirm → admin opens the list, opens a document, decides; applicant sees the outcome; a second admin window gets "already decided"; approved applicant enters the workspace on the next request without signing out. **Add the file name to `MULTI_ROLE_SPECS` in `playwright.config.ts`** (it signs in as applicant, admin and professional).

### Implementation for User Story 2

- [x] T077 [P] [US2] Record the approved G46 and G47 values in the theme file.
- [x] T078 [US2] Add the `adminApplications` namespace to `messages/ar.json` and `messages/en.json`: list, filters, review screen, checklist labels ("Identity matches the name", "Licence is valid for the professional type"), decision buttons, reason box with counter, errors (`review.identityCheckRequired`, `review.alreadyDecided`, `review.notReviewable`, `review.tryAgain`).
- [x] T079 [US2] Add to `src/lib/onboarding/applications-repo.ts`: `listApplications`, `getApplicationForReview`, and `approveApplication` (the **only** function that writes `role = 'professional'`, research R-02). Cite `data-model.md` `professional_accounts.approval_decision_id`, `professional_accounts.approved_at`, `review_decisions.licence_check`, `professional_applications.decided_at`.
- [x] T080 [US2] Create `src/lib/onboarding/review.ts`: the decide core. One transaction: `SELECT … FOR UPDATE` on the application, check `under_review` and `versionNo`, insert the `review_decisions` row, update the application status, then per decision approve (role and `professional_accounts`), reject (role `rejected`), needs-info (nothing else); any failure gives `review.tryAgain` and changes nothing. Cite `data-model.md` `review_decisions.decision`, `review_decisions.reason`, `review_decisions.identity_check`, `review_decisions.decided_by`. Add `listApplications`, `getApplicationForReview` and `decideApplication` server actions in `src/lib/onboarding/actions.ts`, each calling `requireRole(["admin"])` inside. Makes T073 and T074 pass (depends on T079).
- [x] T081 [P] [US2] Create `src/components/onboarding/AdminApplicationsList.tsx` (gap G46: table at 1280, specialties on a second line at 768, stacked cards with the status first at 360; `SegmentedControl` filter).
- [x] T082 [P] [US2] Create `src/components/onboarding/ReviewPanel.tsx` and `src/components/onboarding/DecisionForm.tsx` (gap G47: one column at 360 and 768, two at 1280 mirrored in LTR; the identity check always shown, the licence check only when a number was entered; reason box with 10 to 500 counter shown for needs-info and reject; the reason is shown and written in the applicant's language). Reuse `DocumentList` from T070 for the admin's document rows.
- [x] T083 [US2] Create `src/app/[locale]/(admin)/admin/applications/page.tsx` and `src/app/[locale]/(admin)/admin/applications/[applicationId]/page.tsx`; each calls `requireRole(["admin"], path)` itself and neither is linked from a public screen. Add the "Applications" link to the `/admin` landing page, visible only inside the admin area (depends on T081, T082).
- [x] T084 [US2] Run T073 to T076 and `npx playwright test tests/e2e/onboarding-review.spec.ts --project=chromium-multi-role`. If `AuthRetryableFetchError` appears, run the spec once more before investigating (slice 002 backlog B-01). Check 360, 768, 1280 in both languages by hand.
- [x] T085 **STOP, Stage 5 done.** Commit "stage 5: admin review". Tell the owner what to check by hand (quickstart flows 6 to 9). Wait for the owner's review.

**Checkpoint**: User Stories 1, 2 and 3 work end to end (without emails).

---

## Phase 6: User Story 5 - Email notifications in Arabic and English (Priority: P2), Stage 6

**Goal**: One email per event: the admin when an application becomes reviewable or is resubmitted; the applicant on approval, needs-more-information and rejection. A failed email never changes a decision.

**Independent Test**: Make each of the three decisions and submit in each language; confirm one email per event, in the right language, with the reason where one exists, and nothing sensitive inside.

**Owner first**: owner-setup step 4 (put `ADMIN_NOTIFICATION_EMAIL` in `.env.local`).

### Tests for User Story 5 (write first)

- [x] T086 [P] [US5] `tests/unit/onboarding/notifications.test.ts` (PGlite, fake mail): one record per `(event, application_id, version_no)`, a second run sends nothing more; a failed send marks the record `failed` with a short code and **leaves the decision, status and role untouched**; the applicant's language is used, the admin email is Arabic; sending happens only after the transaction commits.
- [x] T087 [P] [US5] `tests/unit/onboarding/email-contents.test.ts`: build each of the four emails from a fixture containing a password, a document link, a licence number, an identity number, a mobile number and the applicant's name; none appears in any email (the admin email has no name or document either); Western digits; dates in `Africa/Cairo`; no "two working days"; no SMS (existing `no-sms` test still passes).

### Implementation for User Story 5

- [x] T088 [US5] Add the `email` keys for the four emails in both languages to `messages/ar.json` and `messages/en.json` from the draft copy in [contracts/email-messages.md](contracts/email-messages.md) (marked as drafts for the content owner).
- [x] T089 [US5] Add the four templates to `src/lib/email/templates.tsx` using slice 002's frame (`renderFrame`), tokens for colours, plain-text copy with the full link; the reason or message is inserted escaped, as written, in a quoted block.
- [x] T090 [US5] Create `src/lib/onboarding/notifications.ts`: send after the response with `after()`, update the record to `sent` or `failed`, build each email from the application at send time, store no address, reason or number in the record; cite `data-model.md` `notification_records.event`, `notification_records.status`, `notification_records.failure_code`, `notification_records.language`. Makes T086 pass.
- [x] T091 [US5] Write the `queued` notification record **inside** each existing transaction and trigger the send after the commit: `makeReviewable` and `resubmit` and `reapply` (`application_ready`), and the decide core (`application_approved`, `application_needs_info`, `application_rejected`) in `src/lib/onboarding/applications-repo.ts`, `review.ts`, `resubmit.ts`, `reapply.ts`. Add an e2e assertion in `tests/e2e/onboarding-review.spec.ts` that the dev mailbox holds exactly one email per event.
- [x] T092 [US5] Run T086, T087 and the review e2e spec; read `.dev-mail/` to confirm nothing sensitive appears.
- [x] T093 **STOP, Stage 6 done.** Commit "stage 6: notifications". Remind the owner of owner-setup step 4. Wait for the owner's review.

---

## Phase 7: Stage 7, Cleanup, badge, finish (User Stories 4, 6 and 7)

**Goal**: Stored files are removed with their account; the verification badge shows from current state; every screen is responsive and accessible; the whole slice is proven.

**Independent Test**: With accounts in each of the four states, only the professional reaches the workspace; the badge shows only for a verified licence and disappears on suspension; an unconfirmed application is purged with every stored file queued and drained; every screen passes at 360, 768, 1280 in both languages.

**Owner first**: approve gap G49 (badge) and record it in the theme file; owner-setup steps 5 (make the cleanup secret) and 6 (enable `pg_net`, store the secret and base address in Vault, run migration `0007`). Both approvals for the deletion queue and the hourly job are already given.

### Tests (write first)

- [X] T094 [P] [US4] `tests/unit/onboarding/badge-state.test.ts` (PGlite): approval with a number and ticked check shows the badge; no number or unticked check shows none; setting `suspended_at` or `licence_revoked_at` removes it on the next read with no other action; applicant, rejected and client accounts have no `professional_accounts` row and can never show a badge (SC-011, FR-022b).
- [X] T095 [P] [US4] `tests/unit/onboarding/professional-area.test.ts`: `requireProfessionalArea` refuses every applicant and rejected account for every `pro/*` page and lets only the professional through; a status change applies on the next request without sign-out (FR-020, FR-021, SC-005).
- [X] T096 [P] [US6] `tests/unit/onboarding/purge-cascade.test.ts` (PGlite): the existing 7-day purge of an unconfirmed applicant removes application, versions, documents and decisions, **queues every stored path in `storage_deletions`** and leaves the email and mobile free again; the existing purge SQL is not changed (FR-027, SC-012).
- [X] T097 [P] [US6] `tests/unit/onboarding/purge-storage-drain.test.ts` (fake storage): the route refuses a missing or wrong bearer with 404 (constant-time compare); drains the outbox in batches of 100; a missing file counts as deleted; a failed file stays queued and `attempts` rises; sweeps unclaimed pending uploads older than 1 hour and unreferenced objects older than 24 hours; returns only counts.
- [X] T098 [P] [US7] `tests/e2e/onboarding-responsive.spec.ts` (Chromium): every screen of this slice at 360, 768 and 1280 in `/` and `/en`: no horizontal page scroll, nothing clipped, labelled fields, visible focus, targets at least 44px, axe checks (`@axe-core/playwright`), file name, size and error announced.
- [X] T099 [P] `tests/unit/onboarding/no-secrets-in-output.test.ts`: extend slice 002's `tests/unit/auth/no-secrets-in-output.test.ts` so logs, error messages and page source of this slice contain no document name, path, address, licence number or identity number (FR-012).

### Implementation

- [X] T100 [P] [US4] Record the approved G49 values in the theme file; create `src/components/onboarding/VerificationBadge.tsx` (icon plus label "Verified licence", accessible name, neutral tokens, takes the derived boolean) and add the `badge` keys to both translation files.
- [X] T101 [US4] Show the badge from `hasVerificationBadge` read from current rows on the professional workspace landing page and on the admin review screen only (spec Assumptions); add the read query to `src/lib/onboarding/applications-repo.ts`. Makes T094 pass.
- [X] T102 [US6] Create `src/app/api/internal/purge-storage/route.ts` as in [contracts/documents-and-storage.md](contracts/documents-and-storage.md) "Removing files": bearer `INTERNAL_JOB_SECRET` in constant time, 404 on any mismatch, drain the outbox, sweep pending uploads and unreferenced objects, return counts only; cite `data-model.md` `storage_deletions.storage_path`, `storage_deletions.attempts`. Not linked, not in `robots`. Makes T097 pass.
- [X] T103 [US6] Write `drizzle/0007_onboarding_cron.sql` (hand-written): `pg_cron` job `purge-storage`, hourly, calling `net.http_post` to `/api/internal/purge-storage` with the secret and base address read from Vault; the slice 002 job `purge-unconfirmed` is not changed. Needs the owner's steps 5 and 6 on the hosted project; the local PGlite test database must skip it.
- [X] T104 [US7] Run T098 and fix every width, direction and focus problem it finds in the components of Phases 3 to 5. (A clean run with a correctly configured `INTERNAL_JOB_SECRET` found nothing to fix: 8/8 passed.)
- [X] T105 Extend `tests/unit/auth/rules-in-brief.test.ts` so the code and `brief.md` agree on the new rules (name maximum of 100, years 0 to 60, 1 to 5 specialties, exactly 1 identity document and up to 5 certificates, 4 MB application documents, reason 10 to 500, 60-second document link, the three new rate-limit rows). The test checks the numbers against `brief.md` section 8 directly (owner decision 2026-12-13); it does not copy sentences into `spec.md`. It holds its own small table mapping each bucket name (`apply_origin`, `apply_clash_origin`, `upload_origin`) to its brief sentence and compares `limit`, `windowMinutes` and `block` from `src/lib/rate-limit/policy.ts`. **This test needs the owner to have recorded those rules in `brief.md` first** (Constitution X, plan "Follow-ups for the owner"); do not edit `brief.md` and do not weaken the test to pass.
- [X] T106 Run the whole quickstart in [quickstart.md](quickstart.md): sections 1, 3 and 4 on Chromium only; every flow 1 to 12 behaves as written; SC-001 to SC-014 are each shown by a test or a flow. Firefox and WebKit are **not** run unless the owner asks.
- [X] T107 Review `plan.md` Stage notes and this file against what was built; list anything left over as a follow-up (badge-adding admin action FR-022c, suspension and revocation actions, "send again" email action, document retention) without building it.
- [X] T108 **STOP, Stage 7 done.** Commit "stage 7: cleanup, badge, finish". Report to the owner: what was built, what they must do by hand (owner-setup steps 4 to 9 still open), and the open follow-ups. Wait for the owner's review.

---

## Dependencies and execution order

### Phase dependencies

- **Phase 1 (Stage 1)**: no dependencies; runs first. Blocks everything.
- **Phase 2 (Stage 2)**: needs Stage 1 accepted. Blocks every story phase.
- **Phase 3 (US1)** needs Phase 2. **Phase 4 (US3 and owner document link)** needs Phase 3 (applications and uploads exist). **Phase 5 (US2)** needs Phase 4's `DocumentList` and the document route. **Phase 6 (US5)** needs Phases 3 to 5 (it hooks into their transactions). **Phase 7** needs all.
- Stages run in order, and **each stage stops for the owner's review** (CLAUDE.md), so parallel stages are not used.

### Inside a phase

- Tests first and failing, then pure modules, then repository, then actions and routes, then components, then pages.
- Same-file tasks are sequential: `messages/*.json`, `src/lib/db/schema.ts`, `src/lib/onboarding/applications-repo.ts`, `src/lib/onboarding/actions.ts`.

### Parallel opportunities

- Stage 1: T006, T008, T009, T011 after T005 is started.
- Stage 2: T013 to T017 (tests), then T018 to T022, T030 to T032 (different files).
- Stage 3: T036 to T040 (tests); T049 to T051 (theme, picker, files field).
- Stage 4: T056 to T060 (tests); T061 and T063.
- Stage 5: T073 to T076 (tests); T081 and T082.
- Stage 6: T086 and T087.
- Stage 7: T094 to T099 (tests); T100.

### Parallel example: Stage 2 tests

```text
Task: "tests/unit/onboarding/status.test.ts"
Task: "tests/unit/onboarding/badge.test.ts"
Task: "tests/unit/onboarding/file-check.test.ts"
Task: "tests/unit/onboarding/documents-access.test.ts"
Task: "tests/unit/validation/onboarding-rules.test.ts"
```

---

## Implementation strategy

### MVP first

The MVP is **Stage 1 + Stage 2 + Stage 3 (User Story 1)**: the apply form creating an applicant that is held until email confirmation. It is useful only with Stages 4 and 5 (someone must be able to decide), so the first release to real users is Stages 1 to 5, with emails (Stage 6) before launch because the one-working-day promise needs the admin to be told.

### Incremental delivery

1. Stage 1: amendment, existing roles unchanged. Owner reviews.
2. Stage 2: data and rules. Owner reviews.
3. Stages 3 to 5: apply, applicant side, admin review. Owner reviews after each.
4. Stage 6: emails. Stage 7: cleanup, badge, polish.

### Hand steps for the owner (from [owner-setup.md](owner-setup.md), updated)

| Step | Before | What |
|------|--------|------|
| 1 | Stage 3 | Create the private bucket `application-documents` with a **4 MB** limit |
| 3 | Stage 3 | Key check (done by Claude, result reported) |
| 4 | Stage 6 | Set `ADMIN_NOTIFICATION_EMAIL` in `.env.local` |
| 5, 6 | Stage 7 | Cleanup secret, enable `pg_net`, Vault values, run migration `0007` |
| 7 to 9 | Before launch | Update `brief.md`, confirm specialties, decide document retention |

## Notes

- [P] tasks touch different files and have no unfinished dependency.
- Nothing in this list implements a role or status change through a public screen (SC-006), a badge-adding action (FR-022c), suspension or revocation actions (Open Question 1), or editing of email or mobile.
- Never ask the owner to paste a secret; values go only in `.env.local`.
- Commit after each stage with the attribution line required by the session instructions.
