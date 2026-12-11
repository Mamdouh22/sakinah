# Implementation Plan: Accounts and Sign-In

**Branch**: `002-accounts-sign-in` | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/002-accounts-sign-in/spec.md`

## Summary

Add accounts to the foundation app: sign-up (client only), email confirmation, sign-in with email or
mobile, password reset by email, sign-out, three roles with a landing area each, and the screens
and emails for all of that in Arabic and English. Stack as decided in `brief.md` section 15:
Supabase Auth holds identities and passwords, Postgres (Drizzle) holds the profile, role, link
tokens, session policy and rate-limit counters, Resend sends email, and every authorisation
decision is made in Next.js server code.

Four design choices follow from the spec and are explained in [research.md](research.md):

1. **The browser never talks to Supabase.** Every auth call runs on the server. The Supabase keys
   are server-only, public sign-up at Supabase is switched off and the Data API is switched off, so
   the rate limits, role rules and session rules in our code cannot be bypassed by calling
   Supabase directly (R-01, R-02).
2. **The app owns its email links.** Confirmation and reset links are random tokens stored hashed in
   our database, so the 24-hour and 1-hour lifetimes, single use and "newer replaces older" are
   exact, and all email copy comes from the translation files (R-05).
3. **The app owns the session rules.** Supabase's own session limits are project-wide or paid-plan
   only, so the "stay signed in", 12-hour idle, 30-day and 8-hour admin rules are enforced by our
   own session table, checked on every server request (R-07).
4. **Rate-limit counters live in Postgres**, keyed by a keyed hash of what the person typed, so an
   unknown identifier behaves exactly like a known one (R-06).

## Technical Context

**Language/Version**: TypeScript (strict). Node.js: the pinned target is 24 LTS (`.nvmrc`, `engines`) if the diagnosis task in `tasks.md` Phase 1 shows Node 26 is the cause of the unit test failure; otherwise unchanged at 22.12 or later. `tsx`, Playwright and `drizzle-kit` are checked on the pinned version (R-17).

**Primary Dependencies**: Already present: Next.js (App Router), React, next-intl, Tailwind.
New: `@supabase/supabase-js`, `@supabase/ssr`, `drizzle-orm`, `drizzle-kit`, `postgres` (driver),
`resend`, `server-only`. Dev only: `tsx` (runs the admin script and migrations), `@electric-sql/pglite`
(in-process Postgres for repository tests, no Docker). Versions are the current majors, verified at
scaffold time (R-12).

**Storage**: PostgreSQL on Supabase through Drizzle. New tables: `profiles`, `account_tokens`,
`app_sessions`, `rate_limits` ([data-model.md](data-model.md)). Supabase Auth owns `auth.users`.

**Testing**: Vitest for rules and repositories (pure policy modules plus PGlite for the SQL that
matters); Playwright **Chromium project only** for flows. Firefox and WebKit are not run in this
slice (CLAUDE.md, Testing). A test-only clock (R-16) lets the 15-minute pause release be tested; it cannot exist in a production build.

**Target Platform**: As foundation: current browsers, hosted on Vercel, servers outside Egypt accepted.

**Project Type**: Web application, one Next.js project at the repository root.

**Performance Goals**: SC-001 to SC-003 are task-time goals. Server work per request: one session
lookup (cached per request). Sign-in must respond in under 2 seconds in normal conditions.

**Constraints**: No Supabase client in the browser bundle. No secret in any committed file. No SMS
or WhatsApp. Copy only from translation files. Colours only from tokens, including in emails.
Authorisation on the server for every read and write. No horizontal scroll at 360/768/1280.

**Scale/Scope**: MVP volume (hundreds of accounts, one admin). 8 screens, 3 emails, 4 tables, 1
admin script, 3 minimal landing pages.

## Constitution Check

*GATE: passes before research and again after design (below).*

| Principle | How this plan satisfies it |
|-----------|----------------------------|
| I. Bilingual and RTL-first | All screen and email copy in `messages/ar.json` and `messages/en.json` (namespaces `auth`, `email`, plus new codes in `validation`). Neutral Arabic per `arabic-copy-guide.md`. Inputs holding email, mobile or password are left-to-right inside right-to-left pages. Logical properties only. |
| II. Responsive | Every screen is specified at 360/768/1280 in both directions and tested in Chromium at those widths. Auth screens are a single centred card at every width (G35). |
| III. Money, time, ledger | Not touched. All timestamps are `timestamptz` (UTC); this slice displays no times. |
| IV. Confirmed sessions protected | Not touched. Signing out or expiring a login never alters a booking (none exist yet). |
| V. Private, server-authorised | Role and session checked in server code on every page and action (not in layouts alone). No browser Supabase client, Data API off, row security on with no policies as a second lock. Role is never read from input. |
| VI. One validation module | Reuses `normaliseMobile`, `email`, `mobile`, `password`, `loginIdentifier`. Adds the missing rules (`name`, `password.mismatch`, `terms`) to that same module (R-09). |
| VII. Design-system only | New patterns recorded first in [design-system-gaps.md](design-system-gaps.md) (G30 to G39) and approved before the components that need them. |
| VIII. Accessible | Labelled fields, 44px targets, visible focus, error text linked to fields, `aria-live` for form results, show-password control keyboard operable. axe checks in e2e. |
| IX. Business rules tested | Rate limits, session rules, token lifetime and single use, role landing and guard, normalised-mobile uniqueness and neutral failures each have a Vitest test that needs no UI. |
| X. Rules change at the source | The decided rules (unconfirmed accounts removed after 7 days, rate limits, session lengths, link lifetimes, sign-in blocked until confirmed, password digit normalisation) are recorded in `brief.md` sections 7 and 8 with the same wording as `spec.md`, and a unit test fails if the two drift apart. |

**Gate result**: pass. One UX trade-off is acknowledged: R-05, the emailed link opens a page with a button. See Complexity Tracking.

**Re-check after design (data model, contracts, research)**: still passes. The design added no new
visual pattern outside the gaps file, no copy outside translation files, no authorisation outside server code, and
no colour outside tokens (emails read the token file). New package scripts needed: `db:generate`, `db:migrate`,
`admin:create`.

## Project Structure

### Documentation (this feature)

```text
specs/002-accounts-sign-in/
├── plan.md                       # This file
├── research.md                   # Decisions R-01 to R-18, plus the backlog (B-01)
├── data-model.md                 # Tables, roles, state changes
├── owner-setup.md                # Numbered hand steps for the owner (no backend experience needed)
├── quickstart.md                 # How to prove the slice works
├── design-system-gaps.md         # G30 to G39, for the owner to decide
├── contracts/
│   ├── auth-actions.md           # The server operations: inputs, outputs, error codes
│   ├── routes-and-guards.md      # Screens, who may open them, redirects, landing
│   ├── rate-limits-and-sessions.md  # Exact numbers and rules
│   └── email-messages.md         # The three emails, both languages
└── tasks.md                      # Created later by /speckit-tasks
```

### Source Code (repository root)

```text
src/
├── app/
│   ├── [locale]/
│   │   ├── (auth)/                       # public, no shell: logo, language switcher, one card
│   │   │   ├── layout.tsx
│   │   │   ├── sign-in/page.tsx
│   │   │   ├── sign-up/page.tsx
│   │   │   ├── sign-up/check-email/page.tsx
│   │   │   ├── forgot-password/page.tsx
│   │   │   ├── reset-password/page.tsx       # opened from the emailed link
│   │   │   ├── confirm-email/page.tsx        # opened from the emailed link
│   │   │   ├── terms/page.tsx                # placeholder until the privacy wording is decided
│   │   │   └── privacy/page.tsx              # placeholder
│   │   ├── (client)/client/…                 # exists; landing page added, guard added
│   │   ├── (professional)/pro/…              # exists; landing page added, guard added
│   │   ├── (admin)/admin/                    # new: layout, landing page, guard
│   │   └── dev/mailbox/page.tsx              # development and preview only, same gate as the gallery
│   └── api/dev/
│       ├── mailbox/route.ts                  # same gate; used by e2e tests; 404 in production
│       └── clock/route.ts                    # test clock; only when NODE_ENV is not production (R-16)
├── lib/
│   ├── auth/
│   │   ├── actions.ts                        # server actions (contracts/auth-actions.md)
│   │   ├── guards.ts                         # requireRole, getCurrentAccount, landingPathFor
│   │   ├── session-policy.ts                 # pure: is this session still valid at `now`
│   │   ├── sessions.ts                       # create, touch, revoke (uses the table)
│   │   ├── supabase.ts                       # server-only clients (secret and publishable)
│   │   ├── tokens.ts                         # create, hash, consume link tokens
│   │   ├── redirects.ts                      # safe `next` path check
│   │   ├── landing.ts                        # landingPathFor(role), pure
│   │   ├── clock.ts                          # now(); the test offset is ignored in production
│   │   ├── accounts.ts                       # find and insert profiles
│   │   ├── sign-up.ts, sign-in.ts, password-reset.ts   # cores with injected dependencies
│   │   └── (actions.ts calls the cores)
│   ├── rate-limit/
│   │   ├── policy.ts                         # pure: numbers and decisions
│   │   ├── store.ts                          # the SQL upsert, check and clear
│   │   └── keys.ts                           # keyed hash of identifier and origin
│   ├── db/
│   │   ├── client.ts                         # Drizzle on the pooled connection
│   │   └── schema.ts                         # tables from data-model.md
│   ├── email/
│   │   ├── send.ts                           # picks the transport
│   │   ├── transports/dev-file.ts
│   │   ├── transports/resend.ts
│   │   └── templates.tsx                     # builds each email from translations and tokens
│   ├── env.ts                                # checks environment variables, never prints values
│   ├── log.ts                                # the only logging function; redacts secrets (R-15)
│   └── validation/                           # exists; add name, terms, password match (R-09)
├── components/auth/                          # SignInForm, SignUpForm, ForgotForm, ResetForm,
│                                             # PasswordField, FormAlert, RoleLanding
└── proxy.ts                                  # exists; add cookie refresh and cheap sign-in redirect
drizzle/                                      # generated migration plus hand-written SQL files (constraints, jobs, purge)
drizzle.config.ts                             # loads with no environment variables set (generate needs no connection)
scripts/
├── migrate.ts                                # applies drizzle/ in order
└── create-admin.ts                           # the one-time owner script (never imported by the app)
messages/{ar,en}.json                         # add namespaces auth, email; add validation codes
tests/
├── unit/auth/…                               # policies, redirects, tokens, guards
├── unit/db/…                                 # PGlite repository tests
└── e2e/auth-*.spec.ts                        # Chromium only
.env.example                                  # placeholders only
```

**Structure Decision**: Single Next.js project, as the foundation slice. Pure policy modules
(`session-policy.ts`, `rate-limit/policy.ts`) hold every number and decision so tests reach them
without a database or UI (Constitution IX). Database access is in small functions that PGlite tests
exercise. Pages stay thin.

## Answers to the owner's nine questions

| # | Question | Where it is answered |
|---|----------|----------------------|
| 1 | Profile table, roles, mobile lookup | [data-model.md](data-model.md) (profiles), [research.md](research.md) R-03, R-04 |
| 2 | First admin without a public screen | [research.md](research.md) R-10, [owner-setup.md](owner-setup.md) step 12 |
| 3 | Rate limiting | [contracts/rate-limits-and-sessions.md](contracts/rate-limits-and-sessions.md), R-06 |
| 4 | Sessions | [contracts/rate-limits-and-sessions.md](contracts/rate-limits-and-sessions.md), R-07 |
| 5 | Email in development and production | R-11, [contracts/email-messages.md](contracts/email-messages.md), [owner-setup.md](owner-setup.md) part C |
| 6 | Secrets and `.env.example` | R-12 table, [.env.example](../../.env.example) |
| 7 | Manual setup steps | [owner-setup.md](owner-setup.md) |
| 8 | Testing | [quickstart.md](quickstart.md), R-13 |
| 9 | Design-system gaps | [design-system-gaps.md](design-system-gaps.md) |

## Complexity Tracking

| Choice | Why needed | Simpler alternative rejected because |
|--------|-----------|--------------------------------------|
| Our own link tokens instead of Supabase's emailed links | Spec needs 24 h confirm and 1 h reset, single use, newer replaces older, and copy from translation files. Supabase has one expiry for all email links and one template per project in its dashboard. | Using Supabase's links would break FR-010 and FR-023 and put email copy outside the translation files (Constitution I). |
| Our own session table | Spec needs different idle and absolute limits per choice and per role. Supabase's limits are project-wide and some are paid-plan only. | Supabase settings cannot express "8 hours for admin only" or "stay signed in" per login. |
| Confirmation link opens a page with a button, not a direct confirm | Mail scanners open links automatically and would use up a single-use link before the person does. | A direct confirm link would randomly fail for some people. Costs one extra tap. |
| In-process Postgres (PGlite) in tests | Gives real SQL tests (unique constraints, atomic single-use, rate-limit upsert) with no Docker or cloud project. | Mocking the database would not prove the SQL that guards the rules. |
| A scheduled job removing unconfirmed accounts after 7 days (decided 2026-12-10, `brief.md` section 7) | Stops someone holding another person's email or mobile number by signing up with it and never confirming. | Leaving them forever lets anyone block anyone's sign-up. Owner decision R-08. |
