# Quickstart: Proving Accounts and Sign-In Work

Prerequisite: [owner-setup.md](owner-setup.md) parts A and B done, `npm install` run. Rules and numbers are in
[contracts/](contracts/); data in [data-model.md](data-model.md).

## Automated checks (day to day)

| Command | Proves |
|---------|--------|
| `npm test` | Policy rules (rate limits, sessions, token lifetimes, safe `next`, landing by role, neutral failures, sign-up ignores `role`), validation module additions, and repository SQL on PGlite (unique email and mobile under a race, atomic single-use token, token replacement, rate-limit upsert and clearing) |
| `npm run check` | Colours (including emails), translations in both languages, logical properties, lint, types, unit tests |
| `npx playwright test --project=chromium tests/e2e/auth-*.spec.ts` | The flows below in Chrome, at 360, 768 and 1280, in Arabic and English, with an accessibility scan |

Firefox and WebKit are not run for this slice. Only the tests related to the change are run day to day.

## Flows the e2e tests cover (each maps to the spec)

1. **Sign up and confirm** (US1): fill the form at 360 in Arabic; get the "check your email" screen; read the email
   through the dev mailbox route; open the link, tap **Confirm email**; land on sign-in with the confirmed notice.
   Repeat in English.
2. **Missing email or mobile, weak password, mismatch, no terms tick** (US1): each shows its own message under the
   field; no account is created.
3. **Already registered** (US1, Q1): email, mobile, both, with sign in, reset, and resend links; unconfirmed account
   also offers resend.
4. **Sign in by email and by mobile** (US2): `01012345678`, `+201012345678` and Arabic-Indic digits reach the same
   account.
5. **Role landing and refusal** (US2, US5): a client, a professional and the admin (the last two created by a test
   helper with the secret key) each land in their own area; each is redirected away from the others' paths; a
   signed-out visitor is sent to sign-in with `next`.
6. **Neutral failures** (US2): wrong password, unknown email, unknown mobile show the same message.
7. **Unconfirmed sign-in** (US2): correct password blocked with the confirm message and a resend control.
8. **Pause after 5 failures** (US2): the 5th failure pauses; a correct password during the pause shows the same
   message; an unknown identifier pauses the same way. The test then moves the test clock forward 15 minutes
   (`POST /api/dev/clock`, development server only) and sign-in works again. The clock route is not found in the
   production build (R-16).
9. **Forgot password from email and from mobile** (US3): both send one email to the account address; the screen
   says the same thing for an unknown identifier; the link sets a new password, the old one stops working, other
   sessions end, the link cannot be reused, and a "changed" email arrives.
10. **Expired and replaced links** (US1, US3): a second request makes the first link invalid.
11. **Stay signed in** (US2): unticked, the session cookie has no expiry; ticked, it lasts 30 days. Idle limits are
    proven by the Vitest tests with an injected clock.
12. **Sign out** (US2): the area closes and the back button does not reopen it.
13. **Screens** (US4): no horizontal scroll at 360/768/1280 in both languages, 44px targets, labelled fields, axe
    with no serious findings, language switch keeps the form's direction right.
14. **No SMS or WhatsApp** (SC-010): a check that no such provider or code path exists.

15. **Confirm and reset links while signed in as someone else** (US1, US3): both pages open and act on the right
    account; the signed-in session is unchanged; sign-in, sign-up and forgot-password redirect a signed-in visitor.
16. **Nothing sensitive in output** (FR-038): no password, token or token URL in the browser console, in any error
    screen, or in server log output during the flows (R-15).

## Notes: live project setup

**Stage 3, T036 (2026-12-10).** `npm run db:migrate` was run against the owner's live project (`sakinah-dev`) and
applied three migrations: `0000_accounts_tables`, `0001_constraints_rls`, `0002_cron_jobs`. Checked afterwards with
a read-only query: the four tables `profiles`, `account_tokens`, `app_sessions` and `rate_limits` exist, each with
row security on; four cron jobs are active: `purge-rate-limits` (`5 * * * *`), `purge-tokens` (`15 3 * * *`),
`purge-app-sessions` (`30 3 * * *`) and `purge-unconfirmed` (`45 3 * * *`).

**Stage 4, T053 (2026-12-10).** `npm run db:migrate` applied `0003_purge_unconfirmed` to the live project. It re-schedules the same job name as `0002` (`purge-unconfirmed`, `45 3 * * *`, UTC) with the 7-day rule, so there is still exactly one job of that name. Checked with a read-only query of `cron.job`: the four jobs are listed and active, and the `purge-unconfirmed` command contains `email_confirmed_at IS NULL` and `7 days`.

**Stage 5, US2 (2026-12-10).** No migration was needed: sign-in, sessions and the pause use the existing `profiles`, `app_sessions` and `rate_limits` tables. The Chrome e2e specs `auth-sign-in.spec.ts` and `auth-roles.spec.ts` ran against the live project with `@example.test` accounts only (created and deleted by the helper; the real admin account was never used). They clear only the two `signin_*` counters in `rate_limits` and move the test clock through `POST /api/dev/clock` (development server only, reset after each use).

## Manual check by the owner

Run `npm run dev`, then in a normal Chrome window: sign up in Arabic, read the email at `/dev/mailbox`, confirm,
sign in with the mobile number, sign out, use forgot password with the mobile number. Then open `/admin` while
signed in as a client and check you are sent back to your own area. Time each of the three journeys from the
success criteria (create and confirm, sign in on a phone, recover a password) and note the times against SC-001 to
SC-003.

**Stage 6, US3 (2026-12-11).** No migration was needed: reset uses the existing `account_tokens`, `rate_limits` and `app_sessions` tables. `tests/e2e/auth-reset.spec.ts` (Chrome only) ran against the live project with `@example.test` accounts only and passed: reset by email and by mobile in Arabic and English, the newer link replacing the older, a typing mistake not using the link up, the link used once, an unconfirmed account becoming confirmed, a password typed in Arabic-Indic digits working with Western digits, the neutral answer for an unknown address (no email sent), sessions ending, and a reset while signed in as another account leaving that session untouched. It clears only the two `reset_*` counters in `rate_limits`. One new Arabic draft string, `auth.linkInvalidPage.resetIntro`, is waiting for the owner's review in T078.
