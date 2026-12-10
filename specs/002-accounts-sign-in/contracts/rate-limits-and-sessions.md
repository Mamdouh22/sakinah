# Contract: Rate Limits and Sessions

The numbers and rules the code and tests must match. Spec references: FR-005a, FR-009, FR-016, FR-018, FR-023,
FR-025. Rationale: [research.md](../research.md) R-06 and R-07. Storage: `rate_limits` and `app_sessions` in
[data-model.md](../data-model.md).

## Keys

- **Identifier key**: HMAC-SHA256, with `RATE_LIMIT_HMAC_SECRET`, of the typed identifier after trimming and
  lowercasing (email) or after `normaliseMobile` (mobile). It is computed from the typed text alone, **before**
  any account lookup, so an unknown identifier follows exactly the same path.
- **Origin key**: the same HMAC of the caller's address, taken from the host's trusted forwarding header. IPv6
  addresses are reduced to their /64 prefix first.

## Limits

Window = time since the first counted event in the bucket. When the count reaches the limit, `blocked_until` is
set. Events during a block are not counted and do not extend the block.

| Bucket | Counts | Limit | Block | Cleared by |
|--------|--------|-------|-------|------------|
| `signin_identifier` | failed sign-ins for that identifier | 5 in 15 min | 15 min | Successful sign-in or completed reset for that account (both its email key and mobile key); otherwise ends with the block |
| `signin_origin` | failed sign-ins from that origin | 20 in 15 min | 15 min | Not cleared by a success (so one good login cannot reset an attack); ends with the block |
| `signup_clash_origin` | "already registered" outcomes from that origin | 10 in 60 min | 60 min | Ends with the block |
| `signup_origin` | sign-up submissions that pass validation, any outcome | 30 in 60 min | 60 min | Ends with the block |
| `confirm_target` | confirmation emails sent to one address (sign-up and resend) | 5 in 60 min, and 1 per 60 s | until the hour ends | Ends with the window |
| `reset_identifier` | reset requests for that identifier | 5 in 60 min, and 1 per 60 s | until the hour ends | Completed reset |
| `reset_origin` | reset requests from that origin | 20 in 60 min | 60 min | Ends with the block |

Numbers for the sign-up rows are the decision for FR-005a. They count outcomes the person caused, not page views.
Shared mobile-carrier addresses are the reason the origin numbers are generous.

## Rules for every bucket

1. The check runs first. If blocked, the work is not done: no password is checked, no lookup, no email.
2. A blocked sign-in shows the pause message even when the password is correct (FR-016).
3. The response for an unknown identifier is identical, in wording, status and timing, to a known one (a time floor
   of 600 ms on sign-in and forgot-password).
4. Input that fails shared validation is not counted (it is not a guess).
5. An unconfirmed account with a correct password is not a failure and is not counted.
6. The pause message always names the wait and, on sign-in, links to reset password. The wait is the time left in the block or window, rounded up to whole minutes, and shown as "1 hour" when it is exactly 60 minutes, otherwise "N minutes" (`auth.waitHour`, `auth.waitMinutes`).
7. Counters hold no readable personal data.

## Test clock (tests only)

All limits and session rules read time from `now()` in `src/lib/auth/clock.ts`. In `next dev`, a test can move the clock forward through `POST /api/dev/clock` so the 15-minute pause and the 12-hour idle end can be checked without waiting. The offset and the route work **only when `NODE_ENV` is not `production`**: in a production build `now()` ignores any offset and the route returns not found. A unit test sets `NODE_ENV=production` and proves both, and the e2e check against the production build proves the route is not found (R-16).

## Sessions

One `app_sessions` row per sign-in, keyed by the Supabase session id. Every protected page and action calls
`requireRole()`, which loads the account and checks the row. A layout alone is never the check.

| Case | Ends when | Browser cookie |
|------|-----------|----------------|
| Client or professional, "Stay signed in" **not** ticked | The browser closes, **or** 12 hours without activity | No expiry (browser-session) |
| Client or professional, ticked | 30 days after sign-in | Expires in 30 days |
| Admin (tick box ignored) | 8 hours without activity | No expiry |
| Any | Sign-out, password reset, or the row is revoked | Cleared |

"Activity" is any protected request. `last_seen_at` is written when more than 5 minutes old.

When a session fails the check: revoke the row, clear cookies, redirect to sign-in with the notice
`auth.sessionExpired` and the path they wanted as `next` (if it is a valid area path for a client, professional or
admin, see [routes-and-guards.md](routes-and-guards.md)).

The pure function `isSessionValid({ role, keepSignedIn, createdAt, lastSeenAt, revokedAt }, now)` holds these
numbers. Tests cover each row of the table at the boundary (one second before and after).

Password reset: revoke all rows of the account, end its Supabase sessions, then the person signs in again.
