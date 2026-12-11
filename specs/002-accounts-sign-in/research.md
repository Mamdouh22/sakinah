# Research: Accounts and Sign-In

**Written for**: the owner and whoever builds this slice. Each entry is a decision, why, and what was rejected.

Statements about Supabase, Drizzle and Resend behaviour come from the vendors' documentation as understood
today. Items marked **verify** are checked at scaffold time before code depends on them (R-12), the same way
the foundation slice handled version-specific facts.

## R-01. The browser never calls Supabase

**Decision**: No Supabase client in the browser bundle. Every auth call (create user, sign in, sign out,
change password) runs in server code. The Supabase publishable and secret keys are server-only environment
variables (no `NEXT_PUBLIC_` prefix).

**Rationale**: Our rate limits (FR-016), role rules (FR-006, FR-031) and session rules (FR-018) live in our
server code. If the browser held a Supabase key, anyone could call Supabase's sign-in or sign-up endpoints
directly and skip all of them. A server-only key keeps one front door.

**Alternatives**: The usual Supabase pattern (browser client, public key). Rejected: it leaves a second door.

## R-02. Supabase project settings that close the other doors

**Decision**: In the Supabase dashboard, turn **off** "Allow new users to sign up" and turn **off** the Data API
(the automatic REST interface). Keep the email provider on with "Confirm email" on. Leave the phone provider off.
Each table we create also has row security switched on with no policies, as a second lock.

**Rationale**: With sign-up off, only our server (using the secret key) can create users, so no one can make an
account that skips our client-only rule. With the Data API off, nothing can read `profiles` through the public
key. Row security with no policies is a deny-all, not row-based authorisation, so it does not conflict with the
stack decision that authorisation lives in server code.

**Alternatives**: Leave defaults and rely on keeping the key private. Rejected: one mistake exposes every email
and mobile number.

**Verify**: that admin user creation still works with public sign-up off (documented behaviour; test in step 10 of
[owner-setup.md](owner-setup.md)).

**Result (T037, 2026-12-10, live project)**: confirmed. With sign-up off, `auth.admin.createUser` with the secret key
works (also with an `@example.test` address, confirmed or not), and a public `signUp` with the publishable key is
refused with `signup_disabled` (status 422). Only our server can create users.

## R-03. Profile table linked to the Supabase user

**Decision**: `profiles.id` is the Supabase user id, a foreign key to `auth.users(id)` with delete cascade. Name,
email copy, normalised mobile, role, preferred language and terms date live on `profiles`. Details in
[data-model.md](data-model.md).

**Rationale**: One row per person, one id everywhere. Deleting the auth user removes the profile. The role is a
column read by server code on each request, not a claim baked into the login token, so changing a role takes
effect immediately and cannot be forged from the browser.

**Alternatives**: Role inside Supabase `user_metadata` (the user could change it through some paths) or inside the
token (stale until refresh). Rejected.

## R-04. Sign-in by mobile number

**Decision**: The sign-in field accepts an email or a mobile number, classified by the shared `loginIdentifier`
rule. A mobile number goes through `normaliseMobile` (stored form `+201XXXXXXXXX`), is looked up in
`profiles.mobile` (unique), and the email found is used with the password for the Supabase sign-in. An unknown
identifier runs the same steps against a reserved address that cannot exist, then waits so the response time
matches (floor of 600 ms total), so neither the message nor the timing separates known from unknown (FR-015).

**Rationale**: This is the brief's own approach (section 15). One unique index on the normalised number gives
FR-005 even under two simultaneous sign-ups.

**Verify**: that a wrong password for an account whose email is unconfirmed returns the same error as for an
unknown account, and that "email not confirmed" appears only after a correct password. A Vitest integration
check against the real project's behaviour is part of the first e2e run.

**Result (T037, 2026-12-10, live project)**: confirmed. For an unconfirmed account, a wrong password returns
`invalid_credentials` ("Invalid login credentials", status 400), identical to an unknown account and to a wrong
password on a confirmed account. Only the correct password returns `email_not_confirmed` ("Email not confirmed",
status 400). So the sign-in code can map `email_not_confirmed` to the confirm message with no leak of whether an
account exists. Match on the `code` field, not the message text.

## R-05. Confirmation and reset links are our own tokens

**Decision**: A token is 32 random bytes, sent as base64url in the link. Only its SHA-256 hash is stored
(`account_tokens`), with purpose, account, expiry and used time. Confirmation tokens last 24 hours, reset tokens
1 hour. Creating a token of the same purpose for the same account deletes the older unused ones (newer replaces
older). Consuming a token is one atomic `UPDATE Ã¢â‚¬Â¦ WHERE used_at IS NULL AND expires_at > now() RETURNING`, so
two clicks cannot both succeed.

Supabase is told what happened through its admin API: confirm sets the email as confirmed; reset sets the new
password and also confirms the email (FR-026). Supabase sends no email of its own, because we create users
through the admin API and never ask it to send.

The emailed link opens a page, not the action. For confirmation the page shows a **Confirm email** button; for
reset it shows the new-password form. Opening the link does not consume it. Pages carry `Referrer-Policy:
no-referrer` and `noindex`.

**Rationale**: Supabase's email links share one expiry setting, cannot differ by purpose, and their templates
live in the dashboard in one language, which would put copy outside the translation files (Constitution I).
Mail scanners and link previews open links; consuming on open would waste the single use.

**Alternatives**: Supabase magic links and recovery links with the Send Email hook. Rejected for the lifetimes
and the scanner problem. Auto-submit with JavaScript on open. Rejected: some scanners run scripts.

## R-06. Rate-limit counters: Postgres, keyed hashes

**Decision**: One table, `rate_limits`, one row per (bucket, key hash): failure count, window start, blocked-until.
The key is HMAC-SHA256 of the normalised thing typed (lowercased email, or normalised mobile) or of the origin
address, using a server secret. The code never asks whether an account exists before counting, so unknown and known
identifiers use the identical path and wording. The sign-up limit chosen for FR-005a, the sign-in numbers, and the
clearing rules are in [contracts/rate-limits-and-sessions.md](contracts/rate-limits-and-sessions.md).

**Rationale**: Vercel functions have no shared memory, so counters must sit in shared storage; Postgres is already
here and one atomic upsert is enough at MVP volume. Hashing means the table holds no readable emails, mobiles or
addresses.

**Alternatives**: An in-memory map (resets on every deploy and instance). A Redis service (a new vendor for
hundreds of users). Supabase's built-in limits alone (project-wide, not per identifier, cannot do the pause message).

**Known limit**: Several mobile carriers share one address between many phones. The per-origin limits therefore
count failures only, and are set high enough for a shared address (FR-016: 20 in 15 minutes).

## R-07. Sessions: our table decides, Supabase carries

**Decision**: Supabase issues the login and its refresh cookies (through `@supabase/ssr`, on the server only).
At sign-in we also write one `app_sessions` row keyed by the Supabase session id, holding "stay signed in" and the
last-seen time. On every protected request the server checks the login is genuine, then the row against the rules
(12 hours idle unticked, 30 days ticked, 8 hours idle for admin). Failing the rules means revoke, clear cookies,
and send to sign-in with the page they wanted (FR-018). Unticked logins use cookies with no expiry, so the browser
drops them when it closes. A small `sk_mode` cookie remembers ticked or not so token refreshes keep the same
cookie lifetime. The server rules, not that cookie, are what enforce limits.

A password reset revokes every row for the account and removes its Supabase sessions (FR-025, **verify** the
supported call to end all of one user's sessions; fallback is deleting that user's rows in `auth.sessions`
through the direct connection).

**Result (T037, 2026-12-10, live project)**: three ways work, so the fallback is not needed. (a) The supported call
`auth.admin.signOut(accessToken, "global")` removes every session of that user, but it needs one of their access
tokens, which a reset request does not have. (b) Setting a new password with `auth.admin.updateUserById` already
removes all of that user's rows in `auth.sessions` by itself; the old refresh token then fails with
`refresh_token_not_found`. This is what the reset action does, so no extra call is required, and our own
`app_sessions` rows are still revoked by our code. (c) Deleting the user's rows in `auth.sessions` over the direct
connection also works, with the same effect on the refresh token. Use (b), and keep (c) as a belt-and-braces step.

**Rationale**: Supabase's inactivity timeout and time-box are project-wide and, to our understanding, paid-plan
features. They cannot express "admin 8 hours, ticked 30 days". Our table is the authority, so a stolen refresh
token is useless once our rules end the session.

**Cost**: One lookup per protected request, cached for the request. `last_seen_at` is written at most every
5 minutes, so idle timing is accurate to 5 minutes.

## R-08. Unconfirmed accounts expire after 7 days

**Decision**: A scheduled job (`pg_cron`, in the stack) deletes accounts that have never confirmed their email
7 days after creation, freeing the email and mobile number.

**Rationale**: Anyone can sign up with someone else's email or mobile and never confirm, which blocks that person
and makes the "already registered" message a dead end for them. Seven days gives a real owner time to confirm.

**Status**: Decided by the owner on 2026-12-10. Recorded as a rule in `brief.md` section 7 (Accounts and security).

**Result (T037, 2026-12-10, live project)**: confirmed. A real `pg_cron` run (as the `postgres` user, the same user
the `purge-unconfirmed` job runs as) deleted an unconfirmed user created 8 days ago directly from `auth.users`
(`DELETE 1`), and the profile, token and app-session rows of that user were gone by cascade.

## R-09. Missing validation rules go into the shared module

**Decision**: Add to `src/lib/validation`: `name` (at least 3 characters, letters only, at least two words, per
brief section 8), `password.mismatch`, `terms.required`, with messages in both languages. The sign-in and
sign-up forms call only these. Server-side outcomes that are not input rules (wrong details, too many attempts,
already registered) are `auth.*` messages, not validation codes.

**Rationale**: The module has no name rule and no match rule today. FR-003 forbids this slice from defining its own.

## R-10. The first admin: a script the owner runs once

**Decision**: `scripts/create-admin.ts`, run by the owner on their own computer with `npm run admin:create`. It
reads the secret key and database address from `.env.local`, takes name, email and mobile as arguments, and asks
for the password at a hidden prompt (never an argument, never a file). It creates the Supabase user as already
confirmed, inserts the profile with role `admin`, and **refuses to run if any admin already exists**. Nothing in
`src/` imports it, no route calls it, no form field can set a role, and sign-up hard-codes `client` (FR-006,
FR-031). The data model allows many admins; adding more is a later slice.

**Rationale**: The only way to make an admin is to hold the secret key and run code on a machine. The app, even
when hacked at the form level, has no code path that writes the admin role.

**Test**: a unit test asserts that the sign-up action ignores a `role` field and that no file under `src/`
contains the admin-creation code.

## R-11. Email: file sink in development, Resend in production

**Decision**: One `send()` function with two transports, chosen by `EMAIL_TRANSPORT`.
- `dev-file` (default locally and in preview): writes each message to `.dev-mail/` (ignored by git) and shows it
  at `/dev/mailbox` (same gate as the gallery: development and preview only, 404 in production). Links in the
  messages are clickable. A JSON route serves the latest message to a given address for the Chrome tests.
- `resend`: sends through Resend.

**Rationale**: No domain, no Docker, no real inbox. Real delivery testing before a domain exists is possible by
using Resend's test sender, which delivers only to the owner's own Resend account email.

**Production changes** (full steps in [owner-setup.md](owner-setup.md) part C): own a domain, add it in Resend and
publish the DNS records it lists (SPF and DKIM), set `EMAIL_FROM` to an address on that domain, set
`RESEND_API_KEY`, set `EMAIL_TRANSPORT=resend`, set `APP_BASE_URL` to the real https address.

Sending happens after the response is returned (`after()`), so a known account and an unknown one take the same
time on the forgot-password screen.

## R-12. Environment variables and versions

All values live in `.env.local` on the owner's computer and in Vercel's environment settings. `.env.example` holds
placeholders only. `.env*.local` is already ignored by git.

| Variable | Secret? | Used for |
|----------|---------|----------|
| `APP_BASE_URL` | no | Base address in email links (`http://localhost:3000` locally) |
| `SUPABASE_URL` | no | The project address |
| `SUPABASE_PUBLISHABLE_KEY` | server-only | Sign-in calls (older name: anon key) |
| `SUPABASE_SECRET_KEY` | **yes** | Creating users, confirming, resetting passwords (older name: service role key) |
| `DATABASE_URL` | **yes** | Pooled connection for the app, contains the database password |
| `DATABASE_DIRECT_URL` | **yes** | Direct or session connection for migrations and the admin script |
| `RATE_LIMIT_HMAC_SECRET` | **yes** | Keyed hashing of identifiers and origins |
| `EMAIL_TRANSPORT` | no | `dev-file` or `resend` |
| `RESEND_API_KEY` | **yes** | Production sending only. Required only when `EMAIL_TRANSPORT=resend`; may stay empty in development |
| `EMAIL_FROM` | no | Production sender, for example `Sakinah <accounts@YOUR_DOMAIN>`. Required only when `EMAIL_TRANSPORT=resend` |
| `SITE_LAUNCHED` | no | Exists already (indexing switch) |

No `NEXT_PUBLIC_` variable is added. Library versions are the current majors, read from release notes at scaffold
time. **Verify** at that point: Supabase key naming in the dashboard, `@supabase/ssr` cookie options, the
Drizzle Supabase helpers, and the pooled-connection setting (prepared statements off).

**Results of the verify items that need no live project (task T001, 2026-12-10).** Versions installed:
`@supabase/supabase-js` 2.120.0, `@supabase/ssr` 0.12.7, `drizzle-orm` 0.45.4, `drizzle-kit` 0.31.11, `postgres` 4.3.0,
`resend` 6.43.1, `server-only` 0.0.1, `tsx` 4.23.15, `@electric-sql/pglite` 0.6.3. Checked in the installed packages' code
and types, not in the Supabase dashboard.

- **Supabase key naming**: the `@supabase/supabase-js` README now calls the client key the *publishable* key, so
  `SUPABASE_PUBLISHABLE_KEY` matches the library wording. The exact dashboard labels and the `sb_publishable_` /
  `sb_secret_` prefixes are **not** confirmed here; confirm them while the owner does the MANUAL setup task (T035).
- **`@supabase/ssr` cookie options**: the library defaults are `path=/`, `sameSite=lax`, `httpOnly=false`, `maxAge`
  400 days. **The library always writes `maxAge` as 400 days and ignores `cookieOptions.maxAge`** (it spreads the caller's
  options and then sets `maxAge` itself, in `cookies.js`). So the "no expiry when not ticked, 30 days when ticked" rule
  (R-07) cannot be set through `cookieOptions`. The `setAll` callback must rewrite each cookie's options (drop `maxAge`, or
  set 30 days, from the `sk_mode` cookie) before writing it. The session cookies are also not `httpOnly` by default, so
  the callback should set `httpOnly: true` too. T034, T061 and T063 must do this; the cookie-lifetime e2e check (T057)
  proves it.
  **Done in T034 (Stage 2)**: `src/lib/auth/cookies.ts` holds the rule (`sessionCookieAttributes`: drops `maxAge` and `expires` when not ticked, sets 30 days when ticked, always HTTP-only, same-site lax, secure outside development, and leaves a removal alone), and `serverClient()` in `src/lib/auth/supabase.ts` applies it inside `setAll` from the `sk_mode` cookie. **Done in Stage 5 (US2)**: T061 sign-in writes the session cookies and `sk_mode` through the same `sessionCookieAttributes` and `skModeCookie` helpers, in `signInWithPassword().commit(mode)` in `src/lib/auth/supabase.ts`. The cookies are held in memory and written only after the role is known, so an admin never gets a 30-day cookie even with the box ticked. T063 `src/proxy.ts` applies the same rule to every token refresh (`refreshSession`, from the `sk_mode` cookie). Sign-out deletes `sk_mode` and the session cookies. The cookie-lifetime e2e check (T057, `tests/e2e/auth-sign-in.spec.ts`, flow 11) proves it in the browser: no expiry unticked, 30 days ticked, no expiry for an admin, and the lifetime survives refreshes. Nothing is left for R-12 in later stories: the reset story (US3) revokes sessions on the server only and never touches the cookies of whatever browser is signed in.
- **Drizzle Supabase helpers**: `drizzle-orm/supabase` exists and exports `authUsers`, the roles (`anonRole`,
  `authenticatedRole`, `serviceRole`, `postgresRole`, `supabaseAuthAdminRole`) and `authUid`. `authUsers` can be the
  target of the `profiles.id` foreign key (T029).
- **Pooled connection**: `postgres` 4.3.0 has the option `prepare: false` (the old `no_prepare` is deprecated). Use
  `prepare: false` in `src/lib/db/client.ts`.
- **Ending all sessions of one user** (R-07): `auth.admin.signOut(jwt, scope)` exists with scopes `global`, `local` and
  `others`, but it takes the person's JWT, not a user id. Whether sessions can be ended after a password reset (no JWT
  held) is still a [LIVE] item for T037.

## R-13. Testing without Docker or a second cloud project

**Decision**:
- **E2E test accounts** use a password generated at random for each run and never written to a file; the teardown does nothing when the environment is incomplete (S1).
- **Vitest, no database**: policy modules (rate-limit decisions, session validity, token lifetimes, safe redirect
  paths, landing path by role, neutral-message mapping, sign-up ignoring a role field).
- **Vitest with PGlite** (Postgres inside the test process, with a stub `auth.users`): the SQL that guards rules,
  meaning unique email and mobile under a race, atomic single-use token, newer-token replacement, the
  rate-limit upsert and clearing, role enum.
- **Playwright, Chromium project only**, against the running app and the owner's development Supabase project:
  sign-up and confirm, sign-in by email and by mobile, forgot password from email and from mobile, role landing
  and refusal, sign-out, pause message, language and direction, 360/768/1280, axe. A test helper creates
  professional and admin accounts with the secret key (public screens cannot), and deletes every account whose
  email ends `@example.test` after the run.

Run with `--project=chromium`. Firefox and WebKit projects stay in the config for the owner's pre-release run and
are not part of this slice's day-to-day or its tasks.

**Rationale**: Real SQL tests without a container; real flows against the real service.

## R-14. Smaller decisions

- **After reset**: the person is sent to sign-in with a "password saved" notice. Not signed in automatically, so
  the session rules stay in one place. The design's button "save and sign in" becomes "Save password" (G37).
- **Sign-in screen**: one screen for all roles. The design's client or professional chooser is dropped; the role
  decides the landing (G30).
- **`next` path**: after sign-in the person returns to the page they wanted only if it is an area path of their own
  role; anything else goes to their landing. External or odd paths are ignored.
- **Languages**: emails use the language of the page where the request was made. The profile stores the language
  chosen at sign-up for later use.
- **Search engines**: the admin area is disallowed in `robots` and has `noindex`.
- **Signed-in visitors and the link pages**: only sign-in, sign-up and forgot-password redirect a signed-in visitor; confirm and reset pages work for anyone (FR-030a).
- **Link-no-longer-valid page**: asks for the email (reset: email or mobile) and sends a new link with the usual neutral answer.
- **Origin address**: read from the host's trusted forwarding header, not from request fields the browser sets.

## R-15. Nothing sensitive in output

**Decision**: One logging function, `src/lib/log.ts`, is the only way server code writes a log line. It takes an event name and a small set of safe fields, drops keys such as `password`, `token`, `secret`, `authorization`, `cookie`, and replaces anything shaped like an emailed link (`/confirm-email?token=`, `/reset-password?token=`) before writing. Actions return codes, never typed values. Auth and token pages send `Cache-Control: no-store` and `Referrer-Policy: no-referrer`. The product has no analytics in this slice, and none may be added without the same redaction.

**Rationale**: FR-038 forbids passwords, tokens and token URLs in logs, errors, analytics and screens. One door makes that testable.

**Test**: a Vitest check feeds a password, a token and a token URL through every auth core and the logger with the console and logger spied on, and asserts none appears; a source scan asserts auth code does not call `console.*` directly; the Chrome screens test asserts the same for the browser console while the confirm and reset flows run.

## R-16. Test clock

**Decision**: `now()` in `src/lib/auth/clock.ts` is the only clock used by rate limits and sessions. A test offset is stored in server memory and set through `POST /api/dev/clock`. Both exist only when `NODE_ENV !== "production"`. Production builds (including Vercel preview builds, which also run with `NODE_ENV=production`) ignore the offset and return not found from the route.

**Test**: unit test with `NODE_ENV=production` (offset ignored, route handler returns not found); e2e against the production build on the second web server checks the route is not found.

## R-17. Node version for the tools

**Decision**: Vitest 5.1.2 declares support for Node ^22.12, ^24 and 26 or later, so Node 26 is not proven to be the cause of the failing unit tests. The first Phase 1 task finds the cause. If it is Node, the owner installs **Node 24 LTS** (newest 24.x), `engines.node` becomes `>=22.12.0 <26` and `.nvmrc` holds `24`. Whatever the outcome, Playwright (Chrome), `tsx` and `drizzle-kit` are checked on the final version and the result is recorded here.

**Update 2026-12-10 (tasks T003 and T005)**: the cause is **not** Node 26. It is the drive-letter case of the folder path. Node 24 LTS stays the target (`.nvmrc` holds `24`), `engines.node` stays `>=22.12.0` (no upper limit, because Node 26 was never shown to be a problem), and the owner does **not** need to install another Node (T004 skipped).

**Evidence**:

1. A test file importing only `vitest` (`describe`, `it`, `expect`) failed with `TypeError: Cannot read properties of undefined (reading 'config')`.
2. `npm ls vitest vite`: one copy each (vitest 5.1.2, vite 8.4.2). No duplicate or mismatch in `node_modules`.
3. The same file **also failed on Node v24.24.0**, the active Node on this machine. Pools `forks` and `threads` failed; pool `vmThreads` passed (a hint that two copies of Vitest were loaded).
4. The result depended on how the shell wrote the working folder. In Git Bash, `process.cwd()` is `c:\sakina\sakina-handoff` (**lower case** `c:`) and every run failed. In PowerShell it is `C:\sakina\sakina-handoff` (upper case) and every run passed. From Git Bash, `--root .` (kept lower case) passed and `--root C:/sakina/sakina-handoff` failed.
5. Cause: Vitest changes the drive letter of an absolute root to upper case, while Node loads files from the lower case path the shell gave it. The test file's `import "vitest"` and the runner then become two separate copies of Vitest, and the copy the test file uses has no worker state, hence `reading 'config'`. Editor terminals commonly open a folder with a lower case drive letter, which is why it looked like it failed everywhere.

**Fix**: `root: "."` in `vitest.config.ts`. A relative root keeps whatever case the shell gave, so both copies agree. After it, `npm test` passes from Git Bash (lower case) and from PowerShell (upper case).

**Versions on Node v24.24.0**:

- Vitest 5.1.2: `npm test`, 12 files and 111 tests pass, including the password digit tests (FR-003a) in `tests/unit/validation/rules.test.ts`.
- Playwright 1.65.2, Chrome only: `npx playwright test tests/e2e/home.spec.ts --project=chromium` passes (4 of 4) **when it uses the installed Google Chrome** (`PW_CHROMIUM_CHANNEL=chrome`). With no channel it fails to start, because the Playwright Chromium download for this version (`chromium_headless_shell-1255`) is not on this machine. That is a missing browser download, not a code problem. The owner can run `npx playwright install chromium` or keep using the Chrome channel.
- `tsx` 4.23.15: a one-line TypeScript file runs.
- `drizzle-kit` 0.31.11 (with `drizzle-orm` 0.45.4): `--version` works. `generate` with no environment variable set and no database ran correctly against a temporary one-table schema (the temporary schema and its output were removed). `generate` is checked again on the real schema in T030.

**Status**: closed 2026-12-10.

## R-18. Multi-role sign-in tests need a quiet machine

**Decision**: `tests/e2e/auth-roles.spec.ts` (it signs in as a client, a professional and an admin, one after another, and loads many pages each time) runs in its own Playwright project, `chromium-multi-role`, with its tests in order in one worker. The `chromium` project depends on it, so `--project=chromium` still runs it first and alone. Timeouts are not changed.

**Why** (found 2026-12-11, US5, all in `next dev` on the owner's Windows machine):

1. With 3 workers the spec failed 3 of 9 tests on a cold server and 7 of 9 on a warm one. With `--workers=1` it passed 9 of 9. The test code and the sign-in and redirect code are not at fault.
2. The sign-in action took 1 to 9 s, but the answer to the browser took 30 to 35 s. The action renders the page the person lands on before it answers, and under load `next dev` took 18 to 23 s to render that page (sometimes compiling it first). The tests wait 30 s.
3. A second, smaller cause is the network: 1 of 30 fresh HTTPS calls from this machine to Supabase Auth was reset (`ECONNRESET`, after about 4 s). `signInWithPassword` does not retry, so that sign-in ends as the generic error. The server log then shows `auth_sign_in_failed`, `AuthRetryableFetchError`, status 0. One worker cannot prevent this; if it happens, run the spec again.
4. A direct database query was fast (first 656 ms including the connection, then about 95 ms), so this is not a Supabase cold start.

**Notes**: Playwright has no `workers` setting per project, so the project runs first and alone instead. Playwright also runs a dependency project in full even when another file is named, so `playwright.config.ts` adds the dependency only for a run that names no file or names `auth-roles`. `--no-deps` skips it. Any new spec that signs in as several roles back to back goes into `MULTI_ROLE_SPECS` there.

## Backlog (open items, not part of this slice)

**B-01. Sign-in does not retry on a transient network failure.** Sign-in does not retry on a transient network failure (`AuthRetryableFetchError` / connection reset) between the browser and Supabase Auth. A real user hitting this would see the generic error message and would need to retry manually. Worth revisiting later: retry only on network-level errors, not on business errors like wrong password or email-not-confirmed, and without affecting the failed-attempt rate-limit counter. (Seen in R-18, point 3.)

**Evidence added 2026-12-12 (Phase 8, T087).** Five Chrome runs of the auth specs, mostly with one worker, on the same machine: each run had 1 to 5 failures, and every failure that could be traced was `AuthRetryableFetchError` (status 0) from sign-in, sign-up or confirm, or one database statement timeout, never the same tests twice and each test passing in another run. A plain HTTPS check of supabase.com from the machine showed 30 of 30 answered, but slowly (average 1.5 s, worst 7 s). This is far more than the 1 in 30 seen on 2026-12-11 (R-18), so retrying network-level errors (this item) would also make the live tests steadier.
