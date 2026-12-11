---

description: "Task list for accounts and sign-in"
---

# Tasks: Accounts and Sign-In

**Input**: Design documents from `/specs/002-accounts-sign-in/`

**Prerequisites**: plan.md, spec.md (clarified 2026-12-10), research.md, data-model.md, contracts/, quickstart.md, owner-setup.md, design-system-gaps.md (G30 to G39 approved 2026-12-10), `.specify/memory/constitution.md`. Arabic strings are drafts in `specs/001-foundation-shell/arabic-copy-guide.md`, pending owner review.

**Tests**: Included. The spec requires them (FR-039, Constitution IX). **Testing rule for every test task (CLAUDE.md)**: run only the unit tests and the Chrome e2e project, and only the tests related to the change. Playwright is always run as `--project=chromium`. Firefox and WebKit are **not** run in this slice; the owner runs them once before a release.

**Organization**: Grouped by user story (US1 to US5 in spec.md). Pure rules, shared components, translations and database definitions that several stories need are in Phase 2.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: US1 to US5 (spec.md)
- **MANUAL**: a step the owner does by hand. Claude cannot do it and must not ask for keys or passwords in chat.
- **[LIVE]**: needs a real Supabase project. It can run only after the MANUAL setup task and the migration task are done. Tasks without this marker never need Supabase.
- Paths follow plan.md. Nothing real goes into any committed file; `.env.local` is already ignored by git.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Dependencies, scripts and a working test runner. No Supabase project is needed yet.

- [x] T001 Install runtime dependencies `@supabase/supabase-js`, `@supabase/ssr`, `drizzle-orm`, `postgres`, `resend`, `server-only` in `package.json`, at the current majors. Read each package's release notes and record the results of the "verify" items in `research.md` R-12 that do not need a live project (Supabase key naming, `@supabase/ssr` cookie options, Drizzle Supabase helpers, pooled connection with prepared statements off).
- [x] T002 [P] Install dev dependencies `drizzle-kit`, `tsx`, `@electric-sql/pglite` in `package.json`.
- [x] T003 Diagnose the unit test runner failure. When this slice started, every Vitest file in `tests/unit/` failed to load with `TypeError: Cannot read properties of undefined (reading 'config')` (12 of 12 files, also with no change of this slice applied), on Node v26.15.0 with vitest 5.1.2. Vitest 5.1.2 declares support for Node ^22.12, ^24 and 26 or later, so Node 26 is not proven to be the cause. Steps: (1) run one trivial test file that imports nothing but `vitest`; (2) check for two copies of `vitest` or a mismatch with Vite (`npm ls vitest vite`); (3) run the same tests under Node 24 without installing anything (for example `npx -p node@24 node ./node_modules/vitest/vitest.mjs run`); (4) write the cause and the evidence into `research.md` R-17. The outcome is one of two: **Node 26 is the cause** (the next task applies) or **configuration is the cause** (fix it in `vitest.config.ts` or `package.json` and skip the next task).
- [x] T004 *(skipped 2026-12-10: the cause was configuration, not Node; see research.md R-17)* **MANUAL, done by the owner by hand, only if the diagnosis says Node 26 is the cause: install Node 24 LTS.** Go to nodejs.org, download the **Node.js 24 LTS** installer for Windows (the newest 24.x), and run it with the default options. Close and reopen the terminal and the editor. Run `node -v` and check it prints `v24.` followed by numbers. In the project folder run `npm install`. Tell Claude "done". Skip this task if the cause was configuration. (Same steps as `owner-setup.md` Part 0.)
- [x] T005 Apply the Vitest fix. If Node was the cause: set `engines.node` in `package.json` to `>=22.12.0 <26` and add a `.nvmrc` containing `24`. If configuration was the cause: make that fix instead. Get `npm test` passing and confirm the password digit tests in `tests/unit/validation/rules.test.ts` (FR-003a) pass. Then check on the same Node version, and record the versions in `research.md` R-17: Playwright (`npx playwright test tests/e2e/home.spec.ts --project=chromium`, Chrome only; Firefox and WebKit are not run), `tsx` (run a one-line TypeScript file), and `drizzle-kit` (`npx drizzle-kit --version`; `generate` is checked once the config and schema exist). **Every later test task depends on the diagnosis and this task.**
- [x] T006 Add `drizzle.config.ts` at the repository root: schema `src/lib/db/schema.ts`, output folder `drizzle/`, only the `public` schema, connection from `DATABASE_DIRECT_URL`. The config must load, and `drizzle-kit generate` must run, with **no environment variable set and no database connection**; `DATABASE_DIRECT_URL` is read only by `scripts/migrate.ts` and any command that connects.
- [x] T007 Add `scripts/migrate.ts`: applies every file in `drizzle/` in order against `DATABASE_DIRECT_URL` using Drizzle's migrator, prints the names applied, never prints the connection string.
- [x] T008 Add the `package.json` scripts `db:generate` (`drizzle-kit generate`), `db:migrate` (`tsx scripts/migrate.ts`) and `admin:create` (`tsx scripts/create-admin.ts`). The script file `scripts/create-admin.ts` is created in Phase 7.
- [x] T009 [P] Add `src/lib/env.ts` (server-only): reads and checks every variable in `research.md` R-12 (`APP_BASE_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `DATABASE_URL`, `DATABASE_DIRECT_URL`, `RATE_LIMIT_HMAC_SECRET`, `EMAIL_TRANSPORT`, `RESEND_API_KEY`, `EMAIL_FROM`). When a variable is missing or still a placeholder, the error names the variable and never prints any value. `RESEND_API_KEY` and `EMAIL_FROM` are required **only when `EMAIL_TRANSPORT` is `resend`** and may be empty in development. A value is a placeholder when it starts with `YOUR_` or `GENERATE_` or contains `YOUR_` (the forms used in `.env.example`). Add `tests/unit/auth/env.test.ts` (Vitest only), including a check that no `NEXT_PUBLIC_` variable is used for any Supabase value.

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Everything every story needs. Part A needs no Supabase project. Part B starts with the MANUAL task.

**CRITICAL**: No user story starts before Part A is complete. Tasks marked [LIVE] additionally wait for Part B. The owner does the MANUAL setup task while Part A is being built, so Part B can follow without a gap.

### Part A: Rules, theme, components, strings, policies, database definitions (no Supabase project needed)

Order inside Part A: the brief-sync task and the theme values task come first. The five component tasks start after the theme values and run in parallel with each other. New validation codes and their English and Arabic messages are added together (the messages test fails if a code has no message), so run the message tasks right after the three rule tasks.

- [x] T010 [P] Keep `brief.md` and `spec.md` in step (Constitution X, analysis finding C1). On 2026-12-10 `brief.md` section 7 (Accounts and security) received the 7-day purge and the "Sign-in, session and link rules" block (FR-010, FR-011, FR-016, FR-018, FR-023), and section 8 received FR-003a on the Password line, each with the same wording as `spec.md`. Add `tests/unit/auth/rules-in-brief.test.ts` (Vitest only) that reads both files and fails if any of those sentences (and FR-007a) differs between `spec.md` and `brief.md`. If a number changes later, change `brief.md` first, then `spec.md`, then code.
- [x] T011 [P] Add the `name` rule in `src/lib/validation/rules/name.ts` (brief section 8: at least 3 characters, letters only, Arabic or Latin, at least two words) with codes `name.tooShort`, `name.lettersOnly`, `name.twoWords` added to `src/lib/validation/codes.ts` and registered in `src/lib/validation/index.ts`. Spec FR-003.
- [x] T012 [P] Add the password confirmation rule `password.mismatch` in `src/lib/validation/rules/password-confirm.ts`: both values go through `normalisePassword` before they are compared (FR-003a), so a password typed with Arabic-Indic digits matches the same password typed with Western digits. Register the code and the helper in `src/lib/validation/index.ts`.
- [x] T013 [P] Add the `terms` rule `terms.required` in `src/lib/validation/rules/terms.ts`: only an explicit tick passes. Register it in `src/lib/validation/index.ts` and `codes.ts`.
- [x] T014 Extend `tests/unit/validation/rules.test.ts` for `name` (too short, digits or symbols, one word, Arabic and Latin names, extra spaces), `password.mismatch` (including equal passwords typed with different digit scripts) and `terms`. Vitest only. Depends on the Vitest fix and the three rule tasks.
- [x] T015 Theme values for the approved gaps G30 to G39 in `src/theme/theme.css` and `src/theme/tokens.ts`: auth card maximum width 480, email maximum width 560, the show-password button hit area, the alert action-row spacing, and the email palette read from tokens in code (G39). No hex value outside the theme files. Run `npm run check:tokens`.
- [x] T016 [P] Add the centred auth layout (G35) in `src/app/[locale]/(auth)/layout.tsx`: logo, the foundation language switcher, one card of the width from the theme at every breakpoint, gutters 16/24/48. No shell, no sidebar.
- [x] T017 [P] Add `src/components/auth/PasswordField.tsx` (G32 show and hide, 44px, `aria-pressed`, hidden by default and again after submit; G33 hint "at least 8 characters, with letters and digits"). Uses `Field`. The typed value is left to right.
- [x] T018 [P] Add `src/components/auth/IdentifierField.tsx` (G31): one field for an email or a mobile number, value always left to right and aligned to the start edge, error text in the page direction, uses `loginIdentifier` from the shared module.
- [x] T019 [P] Extend `src/components/ui/Alert.tsx` with an optional row of text links under the message (G36, 44px targets, `aria-live` polite) and add `src/components/auth/FormAlert.tsx` for the state alerts named in G36 (pause, unconfirmed, already registered, link invalid, session ended, password saved, email confirmed, check your email).
- [x] T020 [P] Add `src/components/auth/CheckRow.tsx` (G34): a Checkbox row with an inline-links label built from one translated phrase with slots, used for "Stay signed in" and the terms tick.
- [x] T021 Add the new components to the gallery in `src/components/gallery/manifest.ts` and `GalleryContent.tsx` in both languages and directions so the owner can inspect them; extend `tests/e2e/gallery.spec.ts` for the new section (no horizontal scroll at 360/768/1280). Run Chrome only, `--project=chromium`; Firefox and WebKit are not run.
- [x] T022 [P] Add the English strings to `messages/en.json`: namespace `auth` (all keys in `contracts/auth-actions.md`, plus field labels, page titles and button text for the six screens), namespace `email` (all rows in `contracts/email-messages.md`), area names for the three landing pages, and the new `validation` codes (`name.tooShort`, `name.lettersOnly`, `name.twoWords`, `password.mismatch`, `terms.required`). Neutral wording, Western digits. Include `auth.waitMinutes` ("{minutes} minutes") and `auth.waitHour` ("1 hour"), and write `auth.paused` with a `{wait}` slot as in `contracts/auth-actions.md`.
- [x] T023 [P] Add the Arabic strings to `messages/ar.json` for the same keys, copied from the draft section "Accounts and sign-in strings" in `specs/001-foundation-shell/arabic-copy-guide.md` (keep «مسجّل بالفعل» and «نسيت كلمة المرور؟» as written). Draft the Arabic for the new validation codes following the guide's rules and add those rows to the same draft section, marked pending review. Then run `npm run check:translations` and `tests/unit/validation/messages.test.ts` (Vitest only). Use the `{wait}` form of `auth.paused` with `auth.waitMinutes` («{minutes} دقيقة») and `auth.waitHour` («ساعة واحدة»), and update the `auth.paused` row and add the two wait rows in the guide's draft section to match `contracts/auth-actions.md`.
- [x] T024 [P] Rate-limit rules in `src/lib/rate-limit/policy.ts`, pure and with an injected clock: the buckets and numbers of `contracts/rate-limits-and-sessions.md` (sign-in 5 in 15 min per identifier and 20 in 15 min per origin; sign-up clash 10 per hour; sign-up submissions 30 per hour; confirmation email 5 per hour and one per minute; reset 5 per hour and one per minute per identifier, 20 per hour per origin), window start, block, no counting during a block, clearing. Add `src/lib/rate-limit/keys.ts` (HMAC-SHA256 of the normalised identifier or origin; IPv6 reduced to /64). Add `tests/unit/auth/rate-limit-policy.test.ts` (Vitest only): each limit at the boundary, block not extended, an unknown identifier gets exactly the same decisions as a known one, keys identical for `01012345678`, `+201012345678` and Arabic-Indic digits. Time comes from `now()` in `src/lib/auth/clock.ts`; the pause result carries `retryInMinutes` and the wait wording follows `contracts/rate-limits-and-sessions.md` rule 6.
- [x] T025 [P] Token primitives in `src/lib/auth/tokens.ts` (pure part): 32 random bytes as base64url, SHA-256 hash, expiry by purpose (confirm 24 hours, reset 1 hour; see `data-model.md` `account_tokens.purpose` and `account_tokens.expires_at`). Add `tests/unit/auth/tokens.test.ts` (Vitest only): the hash is stable, the raw token is never part of what is stored, expiry boundaries.
- [x] T026 [P] Add `src/lib/auth/landing.ts` with `landingPathFor(role)` (client `/client/next-session`, professional `/pro/calendar`, admin `/admin`) and `src/lib/auth/redirects.ts` with `safeNextPath(next, role)` (only an own-role area path; no `//`, scheme or backslash). Add `tests/unit/auth/redirects.test.ts` (Vitest only), including odd and hostile paths.
- [x] T027 [P] Test clock (R-16): add `src/lib/auth/clock.ts` exporting `now()`, the only clock that rate limits and sessions use, plus an in-memory test offset that is honoured **only when `NODE_ENV !== "production"`**. Add `src/app/api/dev/clock/route.ts` (`POST` sets the offset) that returns not found when `NODE_ENV === "production"`. Add `tests/unit/auth/clock.test.ts` (Vitest only): with `NODE_ENV=production` the offset is ignored and the route handler returns not found; in development the offset moves `now()`.
- [x] T028 [P] Nothing sensitive in output (FR-038, R-15): add `src/lib/log.ts`, the only way server code writes a log line (event name and safe fields; drops keys such as `password`, `token`, `secret`, `authorization`, `cookie`; replaces anything shaped like `/confirm-email?token=` or `/reset-password?token=`). Add `tests/unit/auth/no-secrets-in-output.test.ts` (Vitest only): a password, a token and a token URL are passed through the logger and, once they exist, through every auth core with console and logger spied on, and none appears in any output or returned error; a source scan asserts files under `src/lib/auth/` do not call `console.*` directly. Auth and token pages send `Cache-Control: no-store` and `Referrer-Policy: no-referrer` (checked in the screens e2e task).
- [x] T029 Define the tables in `src/lib/db/schema.ts` and the connection in `src/lib/db/client.ts` (pooled connection, prepared statements off). Follow `data-model.md` exactly and cite it: enum `account_role` (`profiles.role`), `profiles.id` (foreign key to the Supabase user, cascade), `profiles.full_name`, `profiles.email` (lowercase, unique on the lowercase value), `profiles.mobile` (normalised, unique, pattern check), `profiles.preferred_language`, `profiles.terms_accepted_at`, `account_tokens.account_id`, `account_tokens.purpose`, `account_tokens.token_hash` (unique), `account_tokens.expires_at`, `account_tokens.used_at`, `app_sessions.id`, `app_sessions.account_id`, `app_sessions.keep_signed_in`, `app_sessions.created_at`, `app_sessions.last_seen_at`, `app_sessions.revoked_at`, `rate_limits` primary key (`bucket`, `key_hash`), `rate_limits.failures`, `rate_limits.window_started_at`, `rate_limits.blocked_until`. No table has a password or other credential column (FR-019).
- [x] T030 Run `npm run db:generate`, then add the hand-written `drizzle/0001_constraints_rls.sql` (row security on for all four tables with no policies; the mobile pattern check; the unique index on `lower(profiles.email)`; an index on `app_sessions.account_id`; a check that `profiles.preferred_language` is `ar` or `en`) and `drizzle/0002_cron_jobs.sql` (the `pg_cron` jobs `purge-rate-limits` hourly, `purge-tokens` daily, `purge-app-sessions` daily and `purge-unconfirmed` daily, as in `data-model.md`; the first draft of this task listed three and left out the 7-day purge of FR-007a). Keep the two SQL files separate: only the first runs in the in-process test database. `npm run db:generate` must work with no `.env.local` present.
- [x] T031 Build the test database helper `tests/unit/db/harness.ts` using `@electric-sql/pglite`: creates a stub `auth.users`, applies the generated migration and `0001_constraints_rls.sql`, returns a Drizzle client. Add `tests/unit/db/schema.test.ts` (Vitest only): the mobile pattern check rejects `0101234567` and `+201312345678`, both unique indexes refuse a duplicate (email in any letter case), deleting the auth user cascades to every table, the language check rejects `fr`, and no table has a password or other credential column (FR-019).
- [x] T032 Rate-limit storage in `src/lib/rate-limit/store.ts`: one atomic upsert per failure, check, and clear (`rate_limits` in `data-model.md`). Add `tests/unit/db/rate-limit-store.test.ts` on the in-process database (Vitest only): count to the limit, block, no extension during the block, window reset after the window, clear for both keys of an account, concurrent failures counted once each.
- [x] T033 [P] Email layer: `src/lib/email/send.ts` choosing a transport by `EMAIL_TRANSPORT`, `src/lib/email/transports/dev-file.ts` (writes to `.dev-mail/`), `src/lib/email/transports/resend.ts`, and `src/lib/email/templates.tsx` with the shared frame (G39: one column, logo, card, button, validity line, support line `[support contact]`, plain-text copy, `dir` set per language, colours read from `src/theme/tokens.ts`). Add `tests/unit/auth/email-frame.test.ts` (Vitest only): no hex literal in the templates folder, Arabic emails carry `dir="rtl"`, the plain-text part contains the full link, no password or mobile number appears.
- [x] T034 [P] Server-only Supabase clients in `src/lib/auth/supabase.ts`: a secret-key admin client and a publishable-key client built with `@supabase/ssr`, never imported by any client component. Cookie options: no expiry when the session is not ticked, 30 days when ticked, driven by the `sk_mode` cookie (research R-07).

### Part B: Needs a real Supabase project (tasks marked [LIVE])

- [x] T035 **MANUAL, done by the owner by hand: create and connect the Supabase project.** Follow `specs/002-accounts-sign-in/owner-setup.md` Parts A and B, steps 1 to 11: create the project `sakinah-dev`; turn off "Allow new users to sign up" and the Data API; turn on `pg_cron`; fill `.env.local` (copied from `.env.example`) with the URL, publishable key, secret key, the two database addresses, a generated `RATE_LIMIT_HMAC_SECRET`, `APP_BASE_URL=http://localhost:3000` and `EMAIL_TRANSPORT=dev-file`. Keys and passwords go only into `.env.local`, never into chat or any committed file. You can do it while Part A is being built. **Nothing marked [LIVE] can run until it is done.** Tell Claude only "done".
- [x] T036 [LIVE] Apply the migrations with `npm run db:migrate`, then check in the Supabase table view that the four tables exist with row security on, and that the four cron jobs are listed. Record the result in `quickstart.md` notes. Depends on the MANUAL setup task.
- [x] T037 [LIVE] Verify the four open "verify" items from `research.md` against the real project with a throwaway script (not committed): (1) a user can be created with the admin API while public sign-up is off (R-02); (2) a wrong password on an unconfirmed account gives the same error as an unknown account, and "email not confirmed" appears only after a correct password (R-04); (3) the supported way to end all sessions of one user, or the fallback of deleting that user's rows in the auth sessions table (R-07); (4) a `pg_cron` job can delete a user directly from the auth users table and the profile, token and session rows follow by cascade (R-08). Write the findings into `research.md` next to R-02, R-04 and R-07 and adjust `contracts/` if a finding changes a rule (stop and tell the owner if one does).
- [x] T038 [LIVE] Add the end-to-end helpers: `tests/e2e/support/accounts.ts` (creates confirmed client, professional and admin accounts with the secret key, with emails ending `@example.test` and a **password generated at random for each run, kept in memory only and never written to a file or committed**; deletes every such account) and `tests/e2e/support/mailbox.ts` (reads the latest message for an address from the dev mailbox route). Register a global teardown in `playwright.config.ts` that deletes the test accounts and **does nothing when the environment is incomplete**, so e2e runs that do not touch auth are unaffected. Tests that need Supabase skip with a clear message when `.env.local` is incomplete. Chromium project only; do not add or run Firefox or WebKit tests.

**Checkpoint**: Part A is complete: user stories can start. Only the [LIVE] tasks wait for the MANUAL setup task and the migration task.

## Phase 3: User Story 1 - Create a client account (Priority: P1) MVP

**Goal**: A visitor creates a client account and confirms the email, in Arabic or English.

**Independent Test**: Sign up with valid details, read the email in the dev mailbox, open the link, press **Confirm email**, and land on sign-in with the confirmed notice. Missing email or mobile, weak password, mismatch, no terms tick, and an already-registered email or mobile each give their own message and create nothing.

### Tests for User Story 1

- [x] T039 [P] [US1] Unit tests for the sign-up core in `tests/unit/auth/sign-up.test.ts` (Vitest only; fake auth, fake mailer, in-process database): both email and mobile are required; the mobile is stored normalised from every accepted form; the role stored is always `client` and a submitted `role` field is ignored; a password typed with Arabic-Indic or Eastern Arabic-Indic digits reaches the auth service in the Western-digit form, identical to the Western-typed one (FR-003a); the four clash cases of the Q1 decision (email, mobile, both in one account, both in two accounts) return the right codes on the right fields and create nothing and send nothing; the `signup_clash_origin` and `signup_origin` limits apply; a profile insert failure removes the new auth user and sends no email.
- [x] T040 [P] [US1] Repository tests in `tests/unit/db/accounts.test.ts` and `tests/unit/db/tokens.test.ts` (in-process database, Vitest only): two simultaneous sign-ups with one mobile number leave exactly one profile (`profiles.mobile`); a new confirm token deletes the older unused one; consuming a token twice succeeds once; an expired token never consumes (`account_tokens.token_hash`, `account_tokens.expires_at`, `account_tokens.used_at`).
- [x] T041 [P] [US1] [LIVE] Chrome e2e `tests/e2e/auth-sign-up.spec.ts`, run with `--project=chromium` only (Firefox and WebKit not run): quickstart flows 1 to 3 in Arabic and English; includes signing up with a password typed in Arabic-Indic digits (the sign-in with Western digits is checked in US2); opening the confirmation link while signed in as a different account confirms the right account and leaves the signed-in session unchanged (FR-030a); a signed-in visitor opening sign-up is redirected; at 360 width the form shows no horizontal scroll.

### Implementation for User Story 1

- [x] T042 [US1] Account repository in `src/lib/auth/accounts.ts`: find by lowercase email, find by normalised mobile, insert profile (`profiles` fields per `data-model.md`), delete the auth user when the profile insert fails.
- [x] T043 [US1] Token storage in `src/lib/auth/tokens.ts` (extend): create a token and delete older unused tokens of the same purpose and account in one transaction; consume atomically with `UPDATE … WHERE used_at IS NULL AND expires_at > now() RETURNING` (`account_tokens.used_at`, `account_tokens.expires_at`).
- [x] T044 [US1] Sign-up core in `src/lib/auth/sign-up.ts`: validate with the shared module (`name`, `email`, `mobile`, `password`, `password.mismatch`, `terms`), normalise the password with `normalisePassword` before it is confirmed or sent (FR-003a), normalise the mobile with `normaliseMobile`, apply the rate limits first, check clashes, create the auth user (not confirmed) through the admin client, insert the profile with role `client` only, create the confirm token, queue the email with `after()`. Dependencies are passed in so the unit tests can fake them.
- [x] T045 [US1] Server actions `signUp`, `resendConfirmation` and `confirmEmail` in `src/lib/auth/actions.ts` following `contracts/auth-actions.md`. `resendConfirmation` always answers neutrally. `confirmEmail` marks the email confirmed at Supabase only after a successful atomic consume.
- [x] T046 [P] [US1] Confirmation email in `src/lib/email/templates.tsx`: subject, body, button, validity and not-requested line from the `email` namespace, link to `/<locale>/confirm-email?token=…`. Build the link with the foundation locale-prefix rule (Arabic has no prefix, English `/en`), in one helper `src/lib/email/links.ts` shared with the reset email.
- [x] T047 [P] [US1] Development mailbox: `src/app/[locale]/dev/mailbox/page.tsx` and `src/app/api/dev/mailbox/route.ts` (latest message for `?to=`), both returning not found unless `isGalleryEnabled()` from `src/lib/gallery-gate.ts` is true. Extend `tests/e2e/gallery-gate.spec.ts` to check both are not found in the production build (Chromium only).
- [x] T048 [US1] Sign-up screen `src/app/[locale]/(auth)/sign-up/page.tsx` and `src/components/auth/SignUpForm.tsx`: name, email, mobile (accepts any form), password, confirmation, terms row with the two inline links, field errors under the field after blur or submit, `FormAlert` for the clash links (sign in, reset password, resend confirmation), loading state from G29. A signed-in visitor opening this screen is redirected to their landing path (FR-030a).
- [x] T049 [US1] Placeholder terms and privacy pages `src/app/[locale]/(auth)/terms/page.tsx` and `privacy/page.tsx` stating that the text is coming (owner decision: placeholder until the privacy and retention wording is decided). Translated in both languages.
- [x] T050 [US1] "Check your email" screen `src/app/[locale]/(auth)/sign-up/check-email/page.tsx` (address from page state, not the URL) with the resend control and its cooldown message.
- [x] T051 [US1] Confirm-email screen `src/app/[locale]/(auth)/confirm-email/page.tsx` (G37): checks the token on load without consuming it, shows the **Confirm email** button, then redirects to sign-in with the `confirmed` notice; invalid, used, expired or replaced shows the link-no-longer-valid state with a field asking for the email address, which calls `resendConfirmation` (same answer for any address). This page is never redirected for a signed-in visitor (FR-030a). `Referrer-Policy: no-referrer` and `noindex`.
- [x] T052 [US1] Unconfirmed-account purge (decided; `brief.md` section 7 "Accounts and security"): add `drizzle/0003_purge_unconfirmed.sql`, a daily `pg_cron` job that deletes Supabase users whose email is still unconfirmed 7 days after creation (profiles, tokens and sessions follow by cascade). It never touches a confirmed account. The SQL and the selection test need no Supabase; applying it is the next task. Add `tests/unit/db/purge-unconfirmed.test.ts` on the in-process database for the selection rule (the SQL condition kept in one exported constant): 6 days old unconfirmed kept, 8 days old unconfirmed selected, 8 days old confirmed never selected. Vitest only.
- [x] T053 [US1] [LIVE] Apply `drizzle/0003_purge_unconfirmed.sql` with `npm run db:migrate` and check that the daily job is listed (Supabase table view or the `cron.job` table). Depends on the MANUAL setup task and the migration task.

**Checkpoint**: A visitor can create and confirm a client account.

## Phase 4: User Story 2 - Sign in and land in the right area (Priority: P1)

**Goal**: Sign in with email or mobile and a password, land in the area for the role, stay signed in as chosen, sign out, and be paused after repeated failures.

**Independent Test**: With one account of each role, sign in by email and again by mobile; each lands in its own area; wrong details look identical for known and unknown identifiers; the 5th failure pauses; sign-out closes the area.

### Tests for User Story 2

- [x] T054 [P] [US2] `tests/unit/auth/session-policy.test.ts` (Vitest only): `isSessionValid` for each row of the table in `contracts/rate-limits-and-sessions.md`, one second before and after every limit (12 h idle unticked, 30 days ticked, 8 h idle admin, revoked), admin ignores the tick box.
- [x] T055 [P] [US2] `tests/unit/auth/sign-in.test.ts` (Vitest only, fake auth): the same neutral result for a wrong password, an unknown email and an unknown mobile, with no field named; "email not confirmed" only after a correct password and not counted as a failure; a blocked identifier is refused even with the correct password and the auth service is not called; an unknown identifier is blocked the same way after 5 failures; every mobile form reaches the same account; a password typed with Arabic-Indic or Eastern Arabic-Indic digits reaches the auth service identical to the Western-typed form (FR-003a); a successful sign-in clears both keys of the account but not the origin counter.
- [x] T056 [P] [US2] `tests/unit/auth/guards.test.ts` (Vitest only): the role-by-area matrix (client, professional, admin against `/client`, `/pro`, `/admin`), redirect to the own landing path, redirect to sign-in with `next` when signed out, and `sessionExpired` when the policy fails.
- [x] T057 [P] [US2] [LIVE] Chrome e2e `tests/e2e/auth-sign-in.spec.ts` and `tests/e2e/auth-roles.spec.ts`, run with `--project=chromium` only (Firefox and WebKit not run): quickstart flows 4 to 8, 11 and 12. Includes signing in with the Western-digit form of a password set with Arabic-Indic digits, the neutral-failure check against the real Supabase project for an unconfirmed account with a wrong password (R-04), cookie lifetime for ticked and unticked, the pause release after moving the test clock forward 15 minutes through `POST /api/dev/clock` (development server only), and sign-out followed by the browser back button.

### Implementation for User Story 2

- [x] T058 [US2] Session policy `src/lib/auth/session-policy.ts` with `isSessionValid({ role, keepSignedIn, createdAt, lastSeenAt, revokedAt }, now)` holding the numbers from `contracts/rate-limits-and-sessions.md`.
- [x] T059 [US2] Session storage `src/lib/auth/sessions.ts`: create the `app_sessions` row from the Supabase session id (`app_sessions.id`, `app_sessions.keep_signed_in`), touch `last_seen_at` at most every 5 minutes, revoke one, revoke all for an account (`app_sessions.revoked_at`).
- [x] T060 [US2] Sign-in core `src/lib/auth/sign-in.ts`: validate with `loginIdentifier`, check limits before anything else, find the account (a mobile through `profiles.mobile`, then its email; unknown identifiers use the reserved address), apply `normalisePassword` to the password before the Supabase call (FR-003a), enforce the 600 ms response floor, record a failure only for wrong details, clear counters on success, create the session row. A paused result carries `retryInMinutes` for the `{wait}` wording.
- [x] T061 [US2] Server actions `signIn` and `signOut` in `src/lib/auth/actions.ts`; cookies as in R-07 (no expiry when unticked, 30 days when ticked, `sk_mode` cookie); redirect to `landingPathFor(role)` or a valid `next` through `safeNextPath`.
- [x] T062 [US2] Guards `src/lib/auth/guards.ts`: `getCurrentAccount()` (per-request cache, verifies the login with Supabase, loads the profile and the session row, applies the policy, revokes and clears on failure) and `requireRole(allowed)` with the redirect rules of `contracts/routes-and-guards.md`. Pages and actions call it themselves; a layout is never the only check.
- [x] T063 [US2] Update `src/proxy.ts`: keep the existing locale behaviour unchanged, add the Supabase cookie refresh with the cookie options of R-07, and the cheap cookie-present redirect for the three areas (never the authority). Confirm `tests/e2e/language-memory.spec.ts` still passes (Chromium only). The proxy creates Supabase clients lazily and does nothing with Supabase when no auth cookie is present, so e2e tests that do not touch auth (gallery, language memory) still run without `.env.local`.
- [x] T064 [US2] Sign-in screen `src/app/[locale]/(auth)/sign-in/page.tsx` and `src/components/auth/SignInForm.tsx`: `IdentifierField`, `PasswordField`, "Stay signed in" `CheckRow`, links to forgot password and to sign-up, notices from `?notice=` limited to `confirmed`, `passwordSaved`, `sessionExpired`, `FormAlert` for invalid details, unconfirmed (with resend) and pause (names the wait, links to reset), loading state from G29. A signed-in visitor is redirected to their landing path (sign-in, sign-up and forgot-password redirect; the two link pages never do, FR-030a).
- [x] T065 [US2] Landing pages: add the person's name and area name (FR-033, G38) to the existing placeholder landing pages `src/app/[locale]/(client)/client/next-session/page.tsx` and `src/app/[locale]/(professional)/pro/calendar/page.tsx`, add a sign-out control to the client and professional shells, and call `requireRole` in **every** existing page under `src/app/[locale]/(client)/client/` and `src/app/[locale]/(professional)/pro/`.
- [x] T066 [US2] Admin area: `src/app/[locale]/(admin)/admin/layout.tsx` (minimal shell, G38: header with the name and a sign-out control, no sidebar or bottom bar) and `page.tsx`, both guarded for `admin`. Mark `noindex` and disallow `/admin` in `src/app/robots.ts`. Not linked from any public screen.

**Checkpoint**: Sign-in, role landing, sign-out and the pause work for client, professional and admin accounts made by the test helper.

## Phase 5: User Story 3 - Recover access with a password reset (Priority: P1)

**Goal**: A person who forgot their password gets a reset link by email from either their email or their mobile number, sets a new password, and every other session ends.

**Independent Test**: Request a reset by email and again by mobile for one account. Both send one email to the account address; either link sets a new password; the old password stops working; the link cannot be used twice; other sessions end; a "changed" email arrives.

### Tests for User Story 3

- [x] T067 [P] [US3] `tests/unit/auth/password-reset.test.ts` (Vitest only; fake auth and mailer, in-process database): the same answer and the same number of limiter calls for a known and an unknown identifier; a mobile identifier sends to the account email, never to a mobile number; a new request replaces the older token; the limits (one per minute, five per hour, 20 per hour per origin) apply before any lookup; completing a reset sends the new password to the auth service in Western-digit form whatever digit script was typed, and compares the confirmation after normalising (FR-003a); it confirms the email (FR-026), revokes every session of the account, clears the sign-in counters and queues the "changed" notice; a used or expired token changes nothing.
- [x] T068 [P] [US3] [LIVE] Chrome e2e `tests/e2e/auth-reset.spec.ts`, run with `--project=chromium` only (Firefox and WebKit not run): quickstart flows 9 and 10, including a reset for an account that was never confirmed (it becomes confirmed), a reset while signed in as a different account (that session is untouched), and a password typed in Arabic-Indic digits at reset that then works with Western digits at sign-in.

### Implementation for User Story 3

- [x] T069 [US3] Reset core `src/lib/auth/password-reset.ts`: `requestPasswordReset` (validate with `loginIdentifier`, limits first, neutral answer, send after the response through `after()` to the account email), `checkResetToken` (no consume), `completePasswordReset` (validate the password and `password.mismatch`, apply `normalisePassword`, consume the token, set the password and the confirmed email at Supabase, revoke sessions through `sessions.ts` and the method found in the Part B verification task, clear counters, queue the notice). The request response waits for a floor of 600 ms (contract rule 3) so known and unknown identifiers take the same time.
- [x] T070 [US3] Server actions `requestPasswordReset` and `completePasswordReset` in `src/lib/auth/actions.ts` per `contracts/auth-actions.md`; after completion redirect to sign-in with the `passwordSaved` notice and do not sign the person in.
- [x] T071 [P] [US3] Reset and "password changed" emails in `src/lib/email/templates.tsx` from the `email` namespace; reset link to `/<locale>/reset-password?token=…`.
- [x] T072 [US3] Forgot-password screen `src/app/[locale]/(auth)/forgot-password/page.tsx` and `src/components/auth/ForgotForm.tsx` (`IdentifierField`, the neutral answer in a `FormAlert`, cooldown and pause messages). A signed-in visitor opening it is redirected to their landing path (FR-030a).
- [x] T073 [US3] Reset-password screen `src/app/[locale]/(auth)/reset-password/page.tsx` and `src/components/auth/ResetForm.tsx` (G37): token checked on load without consuming, two `PasswordField`s, button text "Save password", link-no-longer-valid state with a field asking for the email or mobile number, which calls `requestPasswordReset` (same answer for any input), never redirected for a signed-in visitor (FR-030a), `Referrer-Policy: no-referrer` and `noindex`.

**Checkpoint**: A forgotten password can be recovered by email, starting from either identifier.

## Phase 6: User Story 4 - Arabic and English on every screen and device (Priority: P2)

**Goal**: Every screen and email works in both languages and directions at 360, 768 and 1280, accessibly, with only approved patterns.

**Independent Test**: Open each screen at the three widths in Arabic and English: no horizontal scroll, all copy translated, fields labelled, targets at least 44px, no serious accessibility findings.

- [x] T074 [US4] [LIVE] Chrome e2e `tests/e2e/auth-screens.spec.ts`, run with `--project=chromium` only (Firefox and WebKit not run): for sign-up, check-email, confirm-email, sign-in, forgot-password, reset-password, the three landing pages and the link-invalid state, at 360, 768 and 1280 in Arabic and English: no horizontal scroll, direction and `lang` correct, typed email, mobile and password values left to right inside the right-to-left page, every control at least 44px, every field labelled, axe with no serious or critical findings; no public screen links to `/admin` (FR-032); auth and token pages send `Cache-Control: no-store` and `Referrer-Policy: no-referrer`; and while the confirm and reset flows run, the browser console and the page text never contain the password, the token or the token URL (FR-038).
- [x] T075 [P] [US4] `tests/unit/auth/email-language.test.ts` (Vitest only): each of the three emails renders in Arabic with `dir="rtl"` and in English with `dir="ltr"`, from translation keys only, with a plain-text copy, the language follows the request locale, and the link in the Arabic email has no `/ar` prefix while the English one starts `/en`.
- [x] T076 [P] [US4] `tests/unit/auth/no-sms.test.ts` (Vitest only, SC-010): no SMS or WhatsApp provider package, code path or translation key exists in `package.json`, `src/` or `messages/`.
- [x] T077 [P] [US4] Extend `scripts/check-tokens.mjs` (and its fixtures in `tests/fixtures/tokens`) so the colour check also covers `src/lib/email/` and `src/components/auth/`, then run `npm run check:tokens`, `npm run check:translations` and `npm run check:logical`.
- [x] T078 [US4] **MANUAL, done by the owner by hand: review the Arabic drafts.** Read the "Accounts and sign-in strings" section of `specs/001-foundation-shell/arabic-copy-guide.md` and the new Arabic validation messages, then reply "approved" or send changes. Claude then marks the section approved and applies any changes to `messages/ar.json`. Approved by the owner on 2026-12-11 as written, no changes; section marked approved in the guide.
- [x] T079 [US4] Fix any layout, direction, target-size or accessibility finding from the screens test and rerun it (Chromium only). Nothing to fix: the screens test found no layout, direction, target-size or accessibility finding in its first and final runs.

**Checkpoint**: All auth screens and emails meet the bilingual, responsive and accessibility rules.

## Phase 7: User Story 5 - Keep the three roles apart (Priority: P2)

**Goal**: Roles are never self-assigned; the single launch admin is created only by the owner's script; every area is closed to the wrong role on the server.

**Independent Test**: No public path creates anything but a client; `npm run admin:create` makes one admin and refuses a second; every role is refused in the others' areas.

### Tests for User Story 5

- [x] T080 [P] [US5] `tests/unit/auth/roles.test.ts` (Vitest only): the sign-up action ignores any submitted `role`, `isAdmin` or similar field; no form component has a `role` input; and a scan asserts that no file under `src/` contains the admin-creation code or writes the value `admin` to `profiles.role` (R-10).
- [x] T081 [P] [US5] `tests/unit/auth/create-admin.test.ts` (Vitest only, in-process database): the script's core function refuses when any `admin` profile exists, creates exactly one confirmed `admin` profile otherwise, and rejects a password that fails the shared rule or a mobile number that fails `normaliseMobile`. The password is normalised with `normalisePassword` like every other password (FR-003a).
- [x] T082 [P] [US5] [LIVE] Extend `tests/e2e/auth-roles.spec.ts` for quickstart flow 5 and the unapproved-professional landing (spec US5 scenario 4), run with `--project=chromium` only (Firefox and WebKit not run): a professional created by the test helper lands in the professional area and is refused in `/client` and `/admin`.

### Implementation for User Story 5

- [x] T083 [US5] Add `scripts/create-admin.ts` (R-10, owner-setup step 12): arguments `--name`, `--email`, `--mobile`; hidden password prompt (never an argument, never echoed, never written); reads the secret key and `DATABASE_DIRECT_URL` from `.env.local`; validates with the shared module; creates the Supabase user already confirmed and inserts the `admin` profile; refuses when an admin exists; prints no key, password or connection string. Keep the core in a function the unit test imports. Nothing under `src/` imports this file.
- [x] T084 [US5] **MANUAL, done by the owner by hand: create the single launch admin.** Run `npm run admin:create -- --name "…" --email … --mobile 01…` (owner-setup step 12), then sign in at `/admin` and check that a client account is refused there. Depends on the MANUAL setup task and on the sign-in screen.

**Checkpoint**: All five stories work; roles cannot be self-assigned.

## Phase 8: Polish and Cross-Cutting Concerns

- [x] T085 Final consistency check: re-run `/speckit-analyze` for `specs/002-accounts-sign-in` and clear anything it reports. The post-planning decisions (7-day purge, `brief.md` sync, signed-in redirect rule, wait wording, test clock, logging rule, Node version) were already written into `spec.md`, `plan.md`, `data-model.md`, `research.md` and the contracts on 2026-12-10; this task only confirms nothing drifted while building.
- [x] T086 Run `npm run check` (colours, translations, logical properties, lint, types, unit tests) and fix anything it reports.
- [ ] T087 Run the whole `quickstart.md` as written: the automated commands, then `npx playwright test --project=chromium tests/e2e/auth-*.spec.ts`. Firefox and WebKit are not run in this slice. Fix failures. **DEFERRED** (not failed, not done): Deferred by owner decision on 2026-12-12 — repeated e2e failures traced to network instability between this machine and Supabase (AuthRetryableFetchError, DB timeouts), not a product bug. Revisit if it recurs or before considering B-01 (sign-in retry).
- [x] T088 Confirm nothing real is committed: `git diff` and `git status` show no key, password or token; `.env.local` and `.dev-mail/` are ignored; `.env.example` has placeholders only.
- [x] T089 **MANUAL, done by the owner by hand: final walkthrough.** Run `npm run dev`; in Chrome sign up in Arabic, read the email at `/dev/mailbox`, confirm, sign in with the mobile number, sign out, use forgot password with the mobile number, and open `/admin` as a client to see you are sent back. Time the three journeys from the success criteria (create and confirm, sign in on a phone, recover a password) and note the times against SC-001 to SC-003. Production setup (`owner-setup.md` Part C, including the delivery-time check for SC-009) is not part of this slice's completion. Done by the owner on 2026-12-12: sign-up and confirm, sign-in by email and by mobile, and password reset by email and by mobile were all fast and worked with no issues, well within SC-001 to SC-003; signing out and opening `/admin` as a client correctly sent the client to their own area.

## Dependencies and Execution Order

### Phase dependencies

- **Phase 1 (Setup)**: no dependencies. The two Vitest tasks (diagnose, then fix; with the owner's Node install in between only if needed) block every test task.
- **Phase 2 Part A**: after Phase 1. Needs no Supabase project; tasks marked [P] run together.
- **Phase 2 Part B**: starts with the MANUAL setup task, which the owner does while Part A is being built; the migration, verification and e2e helper tasks wait for it.
- **Phases 3 to 7 (stories)**: can start after Part A. Only tasks marked [LIVE] wait for Part B. Unit tests, cores, components and pages do not need Supabase and can proceed. US2 and US3 need accounts to exist, which the e2e helper provides, so they do not wait for US1's screens.
- **Phase 8 (Polish)**: after the stories.

### Story dependencies

- **US1** first: nothing depends on another story. It supplies the confirmation email and the token storage that US3 reuses.
- **US2**: needs Phase 2 only (accounts come from the test helper). Reuses US1's account repository.
- **US3**: needs US1's token storage and the email layer.
- **US4**: verifies the screens of US1 to US3, so it runs after them.
- **US5**: needs the sign-in screen (US2) for its manual step; its unit tests can run earlier.

### Within each story

Tests first and failing, then core logic, then actions, then screens. Pure rules and repositories before actions; actions before screens.

### Parallel opportunities

- Phase 2 Part A: the three validation rules; all components in `src/components/auth/`; theme values; both translation files; rate-limit policy, token primitives and redirects; email layer; Supabase clients.
- US1: unit tests, repository tests and the e2e file; the email template and dev mailbox.
- US2: the three unit test files and the e2e files.
- US4: the email-language, no-SMS and token-check tasks.

### Example: Phase 2 Part A in parallel

```text
name, password confirmation and terms rules  |  theme values  |  five auth components  |
English strings and Arabic strings  |  rate-limit policy  |  token primitives  |  redirects  |  email layer
```

## Implementation Strategy

### MVP first (User Story 1)

1. Phase 1, then Phase 2 Part A.
2. The owner does the MANUAL setup task while Part A is built; Part B follows.
3. Phase 3 (US1). Stop and check that a client account can be created and confirmed.
4. Then US2 (sign-in and landing) and US3 (reset); together they are the minimum a person can use.

### Incremental delivery

US1 gives accounts. US2 makes them usable. US3 makes them recoverable. US4 proves the bilingual and responsive rules on every screen. US5 closes the role guarantees. Each ends at a checkpoint that can be shown to the owner.

## Notes

- `[P]` means different files and no dependency on an unfinished task.
- Commit after each task or logical group. Never commit `.env.local`, keys or passwords.
- Chrome e2e only: `--project=chromium`. Firefox and WebKit run once before release or when the owner asks.
- The Arabic strings stay drafts until the owner approves them in the review task of Phase 6.
