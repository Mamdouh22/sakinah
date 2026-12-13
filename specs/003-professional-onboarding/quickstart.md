# Quickstart: Proving Slice 003 Works

A validation guide, not an implementation. Commands are PowerShell, Node v24 LTS. Day to day: unit tests and the
Chromium project only, and only the tests related to the change (CLAUDE.md). Firefox and WebKit run once before release,
or when the owner asks.

## Prerequisites

- Slice 002 is complete and its `.env.local` is filled in (`APP_BASE_URL`, Supabase keys, `DATABASE_*`,
  `RATE_LIMIT_HMAC_SECRET`, `EMAIL_TRANSPORT=dev-file`).
- Migrations `0004` to `0006` applied: `npm run db:migrate`. (`0007` only on the hosted project, [owner-setup.md](owner-setup.md) step 6.)
- Bucket `application-documents` exists (owner-setup step 1). Only the e2e specs and the manual flow below need it; the
  unit tests use a fake storage.
- `ADMIN_NOTIFICATION_EMAIL` set (step 4) for the email checks.
- An admin account exists (`npm run admin:create`, slice 002).

## 1. Fast checks (no browser, no network)

```powershell
npm run check:translations
npm run typecheck
npx vitest run tests/unit/onboarding tests/unit/auth tests/unit/validation
```

Expected: all pass. These prove FR-036 except the flows. See the test map in [plan.md](plan.md).

## 2. Stage 1 only: the amendment

```powershell
npx vitest run tests/unit/auth/guards.test.ts tests/unit/auth/roles.test.ts tests/unit/auth/redirects.test.ts
npx playwright test tests/e2e/auth-roles.spec.ts --project=chromium-multi-role
```

Expected: client, professional and admin land where they did before. Applicant and rejected accounts (made by the test
helper) land on `/application` in Arabic and in English, and opening `/pro/calendar`, `/client/history` or `/admin` sends
them back to `/application`.

## 3. Flows in a browser (Chromium)

Start the app: `npm run dev` (port 3000). Mail appears at `http://localhost:3000/dev/mailbox`.

| # | Flow | Steps | Expected |
|---|------|-------|----------|
| 1 | Apply (US1) | Open `/apply` (and `/en/apply`). Fill every field, choose 2 specialties, upload a JPG as identity and a PDF as a certificate, tick terms, submit | "Check your email" screen. An account with status `applicant` exists, no professional role, one application `awaiting_email`, files only in the private bucket |
| 2 | Bad files (US1.5) | Try a renamed `.txt` as `.jpg`, a 5 MB file (over the 4 MB limit), an empty PDF | Each refused under its field in the current language; nothing saved |
| 3 | Not reviewable yet (US1.13, US2.12) | Before confirming, sign in as admin and open `/admin/applications` | The application is not listed |
| 4 | Confirm and wait (US3.1) | Confirm the email from the mailbox, sign in as the applicant | `/application` shows "under review", the date received, answer time one working day, the notified address. The admin mailbox has one "waiting" email with no name and no document |
| 5 | Gate (US4) | As the applicant open `/pro/calendar` and `/client/history` by typing the address | Sent to `/application`; nothing from the workspace |
| 6 | Needs info (US2.7, US3.2) | Admin opens the application, views the identity document (opens, then fails after about a minute), writes a reason, chooses "needs more information" | Applicant gets one email with the message; `/application` shows it with "Update application". Updating a document and resubmitting returns it to "under review"; the old file is still visible to the admin as replaced |
| 7 | Decide once (US2.10) | In two admin windows decide the same application | One succeeds; the second shows "already decided" |
| 8 | Reject and re-apply (US3.3, US3.4) | Reject with a reason | Applicant sees the reason and "Apply again". Applying again creates a new application, status back to `applicant`, reviewable at once; admin sees "rejected 1 time before" |
| 9 | Approve (US2.4 to 2.6, US4.2, US4.5) | Admin ticks identity check, licence check (when a number was entered), approves | Applicant, still signed in, opens the workspace on the next request. Badge shown only when a number was entered and its check ticked |
| 10 | Client cannot apply (US1.9) | Sign in as a client, open `/apply` | A panel explains it; no form |
| 11 | Cleanup (US6.5) | Apply, never confirm; move the clock or run the purge statement in the test database | Application, decisions and document rows gone; every path queued in the outbox |
| 12 | Widths and languages (US7) | Every screen at 360, 768 and 1280 in `/` and `/en` | No horizontal scroll, nothing clipped, labels and focus visible |

## 4. Automated flows (Chromium only)

```powershell
npx playwright test tests/e2e/onboarding-apply.spec.ts --project=chromium
npx playwright test tests/e2e/onboarding-review.spec.ts --project=chromium-multi-role
```

`onboarding-review.spec.ts` signs in as applicant, admin and professional in turn, so it is in `MULTI_ROLE_SPECS` and runs
in the single-worker project (slice 002 R-18). Occasional `AuthRetryableFetchError` failures are the known network
problem recorded in slice 002's backlog B-01, not a bug of this slice: run the failed spec again once before investigating.

## 5. Before release only

Firefox and WebKit once: `npx playwright test --project=firefox --project=webkit-iphone` for the three screens of
flows 1, 4 and 9.

## Pass criteria

All of: the checks in section 1 and the Chromium specs pass; flows 1 to 12 behave as the table says; SC-001 to SC-014 in
the spec are each shown by a test or a flow above; nothing sensitive appears in `.dev-mail/`, the server log or page
source (the no-secrets test covers the log).
