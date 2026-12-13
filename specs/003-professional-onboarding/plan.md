# Implementation Plan: Professional Onboarding and Approval

**Branch**: `003-professional-onboarding` | **Date**: 2026-12-13 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/003-professional-onboarding/spec.md`

## Summary

A therapist applies through their own form (separate from client sign-up), uploads an identity document and optional
certificates, and becomes an **applicant**. After confirming their email the application is reviewable. The single
Sakinah admin approves, asks for more information, or rejects, with a stored reason. Approval turns the account into a
**professional** in one database transaction; rejection keeps the account as **rejected** so the person can apply
again. Emails go out in Arabic and English. Documents are private and are opened only through short-lived links.

The stack is the one already decided (Next.js App Router, TypeScript, Tailwind, next-intl, Supabase Postgres with
Drizzle, Supabase Auth, private Supabase Storage, `pg_cron`, Resend, Vitest, Playwright). **No new npm package is
added** (see "Dependencies" below). The approach, in six choices, each explained in [research.md](research.md):

1. **The fourth account status is two new values of the existing `account_role` column**: `applicant` and `rejected`
   (R-01). Guards, landing paths and the session code already read that one column on every request, so a status change
   takes effect on the next request (FR-021) with no new lookup.
2. **The professional role is written in exactly one function**, `approveApplication`, inside the same transaction that
   stores the decision (R-02). A source-scanning test fails if any other file writes it.
3. **Files go through our own server, one file per request, at most 4 MB each** (owner decision 2026-12-13, R-04). The
   upload route checks the file by its real content at once and keeps it in private storage as a "pending upload"; the
   application form then refers to the pending uploads by id. The limit is 4 MB because the hosting platform rejects
   request bodies over 4.5 MB. **The browser never calls Supabase**; slice 002's rule is unchanged (no direct-to-storage
   approach).
4. **Documents are served by a redirect to a 60-second signed address**, issued only after a server check that the
   requester is the owner or an admin (R-05).
5. **The 7-day cleanup of unconfirmed accounts is extended to stored files** through an outbox table and a small
   protected route that deletes files through the Storage API, because Supabase blocks plain SQL deletes of stored files
   (R-06, Finding 2).
6. **The decision, the status change, the role change and the notification record are one transaction**; emails are sent
   after the response and a failed email never touches the decision (R-07, R-08).

## Technical Context

**Language/Version**: TypeScript (strict). Node.js v24 LTS (this machine runs v24.24.0; `engines` already allows it). Commands in
this plan's quickstart are PowerShell.

**Primary Dependencies**: Existing only: Next.js, React, next-intl, Tailwind, `@supabase/supabase-js` and
`@supabase/ssr` (server side), `drizzle-orm`, `postgres`, `resend`, `server-only`. Dev: Vitest, Playwright, `tsx`,
`@electric-sql/pglite`, `@axe-core/playwright`. **Added: none.** Considered and rejected, one line each, in
[research.md](research.md) R-10: a file-type sniffing package (about 40 lines of our own code cover JPG, PNG and PDF), a
PDF parsing package (a text scan for the encryption marker is enough), a drag-and-drop or chip-input package (the
design system's own components are used, Constitution VII). **New platform pieces, not packages**: a private Storage
bucket, and the Supabase `pg_net` extension (to let `pg_cron` call the protected cleanup route). Both are owner steps in
[owner-setup.md](owner-setup.md) and need approval.

**Storage**: PostgreSQL on Supabase through Drizzle. New tables: `professional_applications`, `application_versions`,
`application_documents`, `review_decisions`, `professional_accounts`, `pending_uploads`, `notification_records`,
`storage_deletions` ([data-model.md](data-model.md)). Supabase Storage: one private bucket `application-documents`.

**Testing**: Vitest for rules and repositories (pure modules plus PGlite for the SQL that guards the rules); Playwright
**Chromium only** for flows (CLAUDE.md). Any spec that signs in as more than one role is added to `MULTI_ROLE_SPECS` in
`playwright.config.ts` and runs in the single-worker `chromium-multi-role` project (slice 002 R-18). Firefox and WebKit
are not run in this slice. Storage and email are behind small interfaces, so unit tests use in-memory fakes and need no
network.

**Target Platform**: As slices 001 and 002: current browsers, Vercel hosting, servers outside Egypt accepted.

**Project Type**: Web application, one Next.js project at the repository root.

**Performance Goals**: Task times in SC-001 and SC-002. Server work: one profile lookup per request (already cached);
the applicant status page adds one query for the latest application. Document link issue under 500 ms.

**Constraints**: Nothing sensitive in logs (document names, links, identity and licence numbers; FR-012). Copy only
from translation files. Colours only from tokens. Authorisation in server code for every read and write, never
database row rules. Money: none is stored. Times in UTC, shown in `Africa/Cairo`. No horizontal scroll at 360/768/1280.

**Scale/Scope**: MVP volume (tens to hundreds of applications, one admin). 4 public/applicant screens, 2 admin screens,
4 emails, 8 tables, 3 route handlers (upload, document link, storage purge).

## Constitution Check

*GATE: passes before research and again after design.*

| Principle | How this plan satisfies it |
|-----------|----------------------------|
| I. Bilingual and RTL-first | All screen and email copy in `messages/ar.json` and `messages/en.json` (new namespaces `apply`, `application`, `adminApplications`, `specialties`, extra keys in `email` and `validation`). The specialty list is data in the translation files (FR-002a). Statuses name the professional by type, never a hard-coded noun (FR-034, spec US3 scenario 6). Gender-neutral wording per the Arabic copy guide. |
| II. Responsive | Every new screen has its 360/768/1280 layout defined in [design-system-gaps.md](design-system-gaps.md) before it is built, and a Chromium test at the three widths in both directions. The admin list becomes stacked cards at 360. |
| III. Money, time, ledger | No money. All timestamps `timestamptz` (UTC), shown in `Africa/Cairo` through the existing `src/lib/time.ts`. |
| IV. Confirmed sessions protected | Not touched. Suspension is only a stored state that removes the badge; what a suspended professional loses is left to a later slice (spec Open Question 1). |
| V. Private, server-authorised | Documents live in a private bucket with no public address; every read goes through `authoriseDocumentAccess` (owner or admin) in server code, then a 60-second link. No database row rules are relied on (row security stays on with no policies, as in slice 002). The Supabase keys stay on the server. The browser never talks to Supabase: files are uploaded to our own route, which stores them (R-04, owner decision 2026-12-13). |
| VI. One validation module | New rules (licence number, years of experience, specialties, professional type, reason, file kind, size and content, certificate count) are added to `src/lib/validation` with both-language messages. No form defines its own rule. |
| VII. Design-system only | New patterns (multi-select of a fixed list, a multi-file list, status panels, the review checklist, the document viewer) are listed in [design-system-gaps.md](design-system-gaps.md) for owner approval before the components are built. |
| VIII. Accessible | Labelled fields, 44px targets, visible focus, announced file name, size and error, `aria-live` results, axe checks in the e2e tests. |
| IX. Business rules tested | Every FR-036 rule has a Vitest test that needs no UI (see "Test map" below); the e2e tests cover only the flows. |
| X. Rules change at the source | `brief.md` and `commission.md` already carry the 13 December decisions. Three small rule additions this plan needs are listed under "Follow-ups for the owner" so the owner records them in `brief.md` first; a test (like slice 002's `rules-in-brief`) fails if the code and the brief drift apart. |

**Gate result**: pass. Finding 1 (upload path) was decided by the owner on 2026-12-13: 4 MB, through our server. Finding 2
(`pg_net` and the deletion queue) was approved the same day; the `pg_net` switch itself is an owner step in Stage 7.

**Re-check after design (data model, contracts, research)**: still passes. The design added no colour outside tokens, no
copy outside translation files, no authorisation outside server code, no new package.

## Project Structure

### Documentation (this feature)

```text
specs/003-professional-onboarding/
├── plan.md                         # This file
├── research.md                     # Decisions R-01 to R-12
├── data-model.md                   # Tables, status values, state changes
├── owner-setup.md                  # Numbered hand steps for the owner
├── quickstart.md                   # How to prove the slice works (PowerShell)
├── design-system-gaps.md           # G40 onwards, for the owner to decide
├── contracts/
│   ├── application-actions.md      # Server operations: inputs, outputs, error codes
│   ├── routes-and-guards.md        # Screens, who may open them, redirects, the amended landing table
│   ├── documents-and-storage.md    # Upload route, pending uploads, file checks, links, cleanup
│   └── email-messages.md           # The four emails, both languages
└── tasks.md                        # Task list T001 to T108, stage by stage, with the stop rule
```

### Source Code (repository root)

```text
src/
├── app/
│   ├── [locale]/
│   │   ├── (auth)/apply/page.tsx                    # NEW public application form (separate from /sign-up)
│   │   ├── (application)/                           # NEW area for applicant and rejected accounts
│   │   │   ├── layout.tsx                           # minimal shell: logo, name, sign-out, language switcher
│   │   │   └── application/
│   │   │       ├── page.tsx                         # status page: under review / needs info / rejected
│   │   │       ├── update/page.tsx                  # needs-info update form
│   │   │       └── reapply/page.tsx                 # re-apply after rejection (application details only)
│   │   └── (admin)/admin/applications/
│   │       ├── page.tsx                             # NEW list
│   │       └── [applicationId]/page.tsx             # NEW review screen
│   └── api/
│       ├── uploads/route.ts                         # NEW one file per request (max 4 MB): check, store, return pending id
│       ├── documents/[documentId]/route.ts          # NEW 302 to a 60 s signed address after the check
│       └── internal/purge-storage/route.ts          # NEW protected drain of the deletion outbox
├── lib/
│   ├── auth/                                        # AMENDED (Stage 1): roles.ts, landing.ts, guard-rules.ts types,
│   │                                                #   confirm-email.ts (after-confirm hook), redirects.ts (via landing)
│   ├── onboarding/                                  # NEW
│   │   ├── specialties.ts                           # the eight codes (labels are in the translation files)
│   │   ├── status.ts                                # pure: application state machine and allowed moves
│   │   ├── badge.ts                                 # pure: hasVerificationBadge(state)
│   │   ├── file-check.ts                            # pure: sniff real content; PDF checks
│   │   ├── documents-access.ts                      # pure: authoriseDocumentAccess(account, document)
│   │   ├── apply.ts, resubmit.ts, reapply.ts        # cores with injected dependencies
│   │   ├── review.ts                                # decide core: approve / needs info / reject (one transaction)
│   │   ├── applications-repo.ts                     # queries and the transactions
│   │   ├── pending-uploads.ts                       # record, claim and sweep pending uploads
│   │   ├── storage.ts                               # DocumentStorage interface + in-memory fake (T032), Supabase implementation (T043, server only)
│   │   ├── notifications.ts                         # records and sends the four emails after the response
│   │   ├── actions.ts                               # server actions (contracts/application-actions.md)
│   │   └── deps.ts                                  # wires the real dependencies
│   ├── rate-limit/policy.ts                         # AMENDED: apply_origin, apply_clash_origin, upload_origin (T030)
│   ├── validation/                                  # AMENDED: new rules (licence, years, specialties, reason, file)
│   ├── db/schema.ts                                 # AMENDED: enum values, 8 tables
│   ├── email/templates.tsx                          # AMENDED: four new emails
│   └── env.ts                                       # AMENDED: ADMIN_NOTIFICATION_EMAIL, INTERNAL_JOB_SECRET (T031; placeholders in .env.example)
├── components/onboarding/                           # ApplyForm, SpecialtyPicker, DocumentsField, StatusPanel, DocumentList,
│                                                    #   AdminApplicationsList, ReviewPanel, DecisionForm, VerificationBadge
└── proxy.ts                                         # AMENDED: `application` joins the area list
drizzle/
├── 0004_account_status_values.sql                   # ALTER TYPE ... ADD VALUE only (own file, R-01)
├── 0005_onboarding_tables.sql                       # generated
├── 0006_onboarding_constraints_rls.sql              # hand-written: checks, partial unique index, triggers, row security on
└── 0007_onboarding_cron.sql                         # hand-written: storage drain and pending-upload sweep (needs pg_cron + pg_net)
messages/{ar,en}.json                                # new namespaces; new validation and email keys
tests/
├── unit/onboarding/…                                # rules, state machine, badge, access, file check, repo (PGlite)
├── unit/auth/…                                      # AMENDED: roles, guards, landing, redirects matrices
└── e2e/onboarding-*.spec.ts                         # Chromium only; the multi-role ones are in MULTI_ROLE_SPECS
```

**Structure Decision**: One Next.js project, as slices 001 and 002. Pure modules (`status.ts`, `badge.ts`,
`file-check.ts`, `documents-access.ts`, the new validation rules) hold every decision so unit tests reach them without a
database or UI (Constitution IX). Database work sits in `applications-repo.ts` and is exercised against PGlite. Pages
stay thin and call `requireRole` themselves; a layout is never the only check.

## Stages

CLAUDE.md: stop after each implementation stage for the owner's review, and commit after each stage. [tasks.md](tasks.md)
breaks each stage into tasks and keeps the task ids below (A-01 to A-11 are T001 to T011).

| Stage | Contents | Needs owner first |
|-------|----------|-------------------|
| **1. Slice 002 amendment** | Tasks A-01 to A-11 below. After this stage the three existing roles behave exactly as before, and an applicant or rejected account (made by a test helper) signs in to a placeholder "application under review" page and is refused everywhere else. | Approve touching finished slice 002 (spec Dependencies) |
| **2. Data and rules** | Migrations 0005 and 0006, schema, the pure modules (state machine, badge, file check, access), the new validation rules and translations, PGlite repository tests. No screens. | Approve the Q3 field limits to be written into `brief.md` |
| **3. Apply** | Upload route and pending uploads, storage adapter, file checks, `apply` core, the public form at `/apply`, "client cannot apply" and "signed-in redirect" behaviour, the confirm-email hook that makes an application reviewable. **Known, accepted gap:** the automatic hourly file sweep is built only in Stage 7, so from Stage 3 to Stage 7 unclaimed or orphaned files are not removed within about an hour (accepted during development, owner 2026-12-13; spec FR-027, tasks T055). | Approve G40 to G42 (form gaps), G44 (applicant shell, built in Stage 1) and G45 (info alert); owner-setup steps 1 and 3 (bucket, key check). Finding 1 is already decided |
| **4. Applicant side** | The real status page for each state, update after "needs more information", re-apply after rejection, the document link route for the owner. | Approve G43 (status panels) and G48 (document link row) |
| **5. Admin review** | Applications list, review screen, checks, the three decisions in one transaction, document viewing for the admin, the "already decided" refusal. | Approve G46 and G47 |
| **6. Notifications** | Four emails, the notification records, failure handling, the admin address from configuration. | Owner-setup step 4 (admin address) |
| **7. Cleanup, badge, finish** | The storage outbox, drain route and cron jobs, the badge component and its states, the full e2e flows, responsive and accessibility checks at the three widths. | Approve G49 (badge); owner-setup steps 5 and 6 (Finding 2 is already approved) |

### Stage 1 in detail: the slice 002 amendment (real tasks, per the request and spec Dependencies)

Slice 002 assumed exactly three roles. These tasks extend its **account status handling**, its **sign-in landing logic**
and its **access guards**. Nothing about how client, professional or admin behave changes; each task ends with a test.

| Task | What | Files |
|------|------|-------|
| **A-01** | Owner approves the amendment (it changes a finished slice and its contract text). | none |
| **A-02** | Migration `0004_account_status_values.sql`: `ALTER TYPE account_role ADD VALUE 'applicant'` and `'rejected'`, in a file of their own and **not used anywhere else in that file** (a new enum value cannot be used in the transaction that adds it; the migrator applies the files together). Add the same two values to the Drizzle enum. Check the PGlite test database accepts the file. | `drizzle/0004_*.sql`, `src/lib/db/schema.ts` |
| **A-03** | **Account status handling.** `ROLES` becomes `client`, `applicant`, `rejected`, `professional`, `admin`. Add the pure helpers `isApplicantStage(role)` (applicant or rejected) and keep `isRole`. Because `Record<Role, …>` maps exist in `landing.ts` and elsewhere, the compiler lists every place that must now say something; fix each. | `src/lib/auth/roles.ts` and compiler-listed files |
| **A-04** | **Sign-in landing logic.** `landingPathFor("applicant")` and `("rejected")` both return `/application`. `AREA_SEGMENT` gets `application` for both. `safeNextPath` already works from these two maps, so a `next` inside `/application` is honoured for those two statuses and for nobody else. | `src/lib/auth/landing.ts`, `redirects.ts` (tests only) |
| **A-05** | **Access guards.** `decideAccess` already sends a wrong-role visitor to that account's own landing path; with A-04 an applicant or rejected account opening `/pro/…`, `/client/…` or `/admin/…` is sent to `/application`, and a professional, client or admin opening `/application` is sent to their own landing. Add the one shared check the spec asks for (FR-020): `requireProfessionalArea(path)` = `requireRole(["professional"], path)`, used by every page of `(professional)`. Replace the existing direct `requireRole(["professional"], …)` calls with it. | `src/lib/auth/guards.ts`, the eight `pro/*` pages |
| **A-06** | **Proxy and headers.** Add `application` to the area test in `proxy.ts` and to `AREA_PATHS` in `next.config.ts` (no-store). | `src/proxy.ts`, `next.config.ts` |
| **A-07** | **The "application under review" landing page.** New `(application)` route group with a minimal layout and a first version of `/application` that shows the under-review text from the translation files (full states come in Stage 4). It calls `requireRole(["applicant","rejected"], "/application")` itself and never renders an error or a blank page, including when the account has no application row yet (shows the neutral under-review text). | `src/app/[locale]/(application)/…`, `messages/*.json` |
| **A-08** | **Test helper.** Extend the e2e account helper so `TestRole` can be `applicant` or `rejected` (profile row written directly, since no public screen can). | `tests/e2e/support/accounts.ts` |
| **A-09** | **Unit tests.** Matrix of 5 statuses × 4 areas for `decideAccess` (only the right one is allowed; every other lands on its own path; applicant and rejected never reach the workspace). `landingPathFor` and `AREA_SEGMENT` cover every status. `safeNextPath` for the two new statuses. `roles.test.ts` source scan updated: the only files allowed to write a role are listed by name (`sign-up` → client, the apply and reapply cores → applicant, the review core → professional or rejected, `create-admin` → admin). | `tests/unit/auth/*.test.ts` |
| **A-10** | **E2E.** Extend `auth-roles.spec.ts` (already in `MULTI_ROLE_SPECS`, single worker, R-18) with an applicant and a rejected account: sign-in lands on `/application` in both languages; typing `/pro/calendar`, `/client/history`, `/admin` lands back on `/application`; a signed-out visitor to `/application` goes to sign-in with `next`. Chromium only. | `tests/e2e/auth-roles.spec.ts` |
| **A-11** | **Slice 002 documents.** Add an "Amended by slice 003" note and the new rows to slice 002's `data-model.md` (role enum), `contracts/routes-and-guards.md` (landing table, guard table) and `spec.md` FR-027. See the amended tables in [contracts/routes-and-guards.md](contracts/routes-and-guards.md). | `specs/002-accounts-sign-in/*` |

**Done when** `npm run check` passes, the Chromium auth specs pass, and a hand check shows: client, professional and
admin sign in and land exactly as before; an applicant and a rejected account (made by the helper) land on
`/application` and cannot open any other area.

## Test map (FR-036 → where it is proven)

| Rule | Test |
|------|------|
| Applicant status at application; no professional role then | `tests/unit/onboarding/apply.test.ts` (PGlite) |
| Professional role granted only on approval, in the same step as the decision | `tests/unit/onboarding/review.test.ts` (PGlite, forces a failure mid-way and checks nothing changed) and `roles-written-once.test.ts` (source scan) |
| Non-therapist type refused; client cannot apply; no free-text specialty | `apply.test.ts`, `validation/onboarding-rules.test.ts` |
| File type, size, real content, unreadable PDF | `file-check.test.ts` |
| Document access by owner, admin, others; link life 60 s | `documents-access.test.ts`, `documents-route.test.ts` |
| Approval needs identity check, not licence check; licence optional; reason required; decided once | `review.test.ts` |
| Badge only with number entered and check ticked; gone on suspension or revocation | `badge.test.ts` (pure) and `badge-state.test.ts` (PGlite) |
| Status gate for every status; immediate effect; applicant sign-in never errors | `guards.test.ts` (matrix), `application-page.test.ts`, e2e |
| Not reviewable before email confirmed; re-apply unlimited; rejected account kept | `confirm-hook.test.ts`, `reapply.test.ts` (PGlite) |
| 7-day cleanup removes application, decisions and queues every stored file | `purge-cascade.test.ts` (PGlite; checks the outbox rows) and `purge-storage-drain.test.ts` (fake storage) |
| Email failure never changes a decision; one email per event; nothing sensitive inside | `notifications.test.ts`, `email-contents.test.ts` |
| Code and `brief.md` agree on the new rules | `rules-in-brief.test.ts` |

## Findings the spec did not anticipate

Each has a recommended answer that this plan already follows. Owner decisions of 2026-12-13: Finding 1 decided (4 MB,
through our server), Finding 2 approved, Finding 5 confirmed. Nothing here still waits on the owner.

| # | Finding | Recommendation (followed in this plan) |
|---|---------|----------------------------------------|
| 1 | The host rejects request bodies over 4.5 MB; the spec accepted 5 MB files | **Decided: 4 MB per file, one file per request through our server** (research R-04). The pre-signed direct upload was not chosen |
| 2 | Supabase blocks SQL deletes of stored files, so slice 002's 7-day purge would leave identity documents behind | **Approved:** deletion outbox plus a protected hourly route called by `pg_cron` through `pg_net` (research R-06) |
| 3 | A new enum value cannot be used in the transaction that adds it | Own migration file; nothing else uses the values in it (research R-01). No owner decision |
| 4 | Confirming at Supabase can succeed while our update fails, leaving a confirmed person stuck at "waiting for email" | Idempotent `makeReviewable`, run again when the status page loads (research R-08). No owner decision |
| 5 | The spec says the applicant may "change their details" but not which | **Confirmed:** name, application details and documents only; email and mobile are not editable in this slice |
| 6 | If the server stops between a decision and its email, the email is never sent (sending again would break "never repeats") | The status page is the truth; a later admin "send again" action. No owner decision now |
| 7 | The admin email has no stated language | Arabic; only the address is configuration. No owner decision now |
| 8 | A password-protected PDF cannot be detected perfectly without a PDF library | Text scan for the encryption marker; the admin still sees the file (research R-10). No owner decision |

## Follow-ups for the owner (not blockers)

- Update `brief.md` section 8 with the Q3 field limits (confirmed 2026-12-13), the **name maximum of 100 characters** (new, also applies to client sign-up), the **4 MB limit for application documents**
  (receipts stay at 5 MB, slice 4), the 60-second document link life, and the new rate-limit rows (Constitution X). Until then the plan uses the spec's recommendations.
- Confirm the provisional specialty list before launch (spec follow-up). It is data in the translation files.
- Retention of documents (spec Open Question 2) is unchanged: no deletion other than the 7-day rule.

## Complexity Tracking

| Choice | Why needed | Simpler alternative rejected because |
|--------|-----------|--------------------------------------|
| One file per request through `/api/uploads` | The host rejects bodies over 4.5 MB in total, so identity plus certificates cannot travel in one submit request | Sending all files with the form fails as soon as the files add up to more than 4.5 MB |
| `pending_uploads` table | Holds each checked file for a visitor who has no account yet, until the form is submitted; lets the submit step refer to files by id and lets a sweep remove abandoned ones | A visitor has no account to own a folder; without it abandoned files could never be told apart from live ones |
| Storage deletion outbox and a protected drain route | Supabase blocks SQL deletes of stored files; the 7-day purge must remove them (FR-027) | Deleting only the rows leaves identity documents in storage forever |
| `applicant` and `rejected` as enum values | One column read on every request keeps guards, landing and the "next request" rule simple | A separate status column or deriving from the latest application adds a query to every guard call and a second source of truth for who may enter the workspace |
| Documents attached with `added_in_version` and `removed_in_version` | Keeps replaced files for the admin's history without copying rows or files | Copying document rows per version makes two rows point at one file and complicates deletion |
