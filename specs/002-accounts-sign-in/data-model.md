# Data Model: Accounts and Sign-In

All times are `timestamptz` (UTC). Names are for the database; Drizzle field names follow the project style.
Every table has row security **on with no policies** (deny-all for the Supabase public interface); the app connects
with its own server connection (research R-02). No table stores a password or a readable token.

## Account role

> **Amended by slice 003** (owner approval 2026-12-13, migration `drizzle/0004_account_status_values.sql`). The enum
> gains two values, `applicant` and `rejected`. Slice 002 assumed exactly three roles; there are now five.

A database enum `account_role`: `client`, `professional`, `admin`, and (slice 003) `applicant`, `rejected`.
"Admin" is the Sakinah admin team. Exactly one per profile. Public sign-up writes `client` and nothing else.
`applicant` is written by the professional application, `professional` and `rejected` only by the admin review in
slice 003. `admin` is written only by the owner's script. Several admins are allowed by the model; nothing limits the count
in the database.

## profiles

One row per person. `id` is also the Supabase user id.

| Field | Type | Rules |
|-------|------|-------|
| id | uuid, primary key | Foreign key to `auth.users(id)`, delete cascade |
| full_name | text, not null | Shared name rule (R-09) |
| email | text, not null | Stored lowercase and trimmed. Unique index on the lowercase value. Copy of the sign-in email, kept for lookup |
| mobile | text, not null | Normalised `+201XXXXXXXXX` only, unique, check constraint on the pattern `^\+201[0125][0-9]{8}$`. Never verified |
| role | account_role, not null | See above. No default in code paths that take input |
| preferred_language | text, not null | Check constraint: `ar` or `en`. From the language in use at sign-up |
| terms_accepted_at | timestamptz, not null | Set at sign-up |
| created_at, updated_at | timestamptz | |

There is **no password or other credential column** on `profiles` or anywhere in these tables (FR-019). Credentials live with Supabase Auth, which can hold more than one kind per person.

Email-confirmed state is **not copied**. Supabase's `auth.users.email_confirmed_at` is the one source; sign-in
is refused by Supabase until it is set.

Why a copy of the email: the mobile sign-in finds the email in one query on our own table.

## account_tokens

Single-use links (R-05).

| Field | Type | Rules |
|-------|------|-------|
| id | uuid, primary key | |
| account_id | uuid, not null | Foreign key to `profiles(id)`, delete cascade |
| purpose | enum `confirm_email` or `reset_password` | |
| token_hash | text, not null, unique | SHA-256 of the random token. The token itself is never stored |
| expires_at | timestamptz, not null | created + 24 h for confirm, + 1 h for reset |
| used_at | timestamptz, null | Set once, atomically |
| created_at | timestamptz | |

States: **issued** → **used** or **expired** or **replaced** (deleted when a newer one of the same purpose and
account is created). A used, expired or unknown token all show the same "link no longer valid" screen.

## app_sessions

The session rules (R-07). `id` is the Supabase session id taken from the login token.

| Field | Type | Rules |
|-------|------|-------|
| id | uuid, primary key | Supabase session id |
| account_id | uuid, not null | Foreign key to `profiles(id)`, delete cascade |
| keep_signed_in | boolean, not null | The tick box. Forced false for `admin` rules (ignored) |
| created_at | timestamptz | |
| last_seen_at | timestamptz | Updated at most every 5 minutes |
| revoked_at | timestamptz, null | Set by sign-out, expiry, or password reset |

Validity at time `now`: not revoked, and by the account's role and choice, the limits in
[contracts/rate-limits-and-sessions.md](contracts/rate-limits-and-sessions.md). Index on `account_id` so a reset
revokes them all.

## rate_limits

Counters (R-06). No account, email, mobile or address is stored readably.

| Field | Type | Rules |
|-------|------|-------|
| bucket | text | Names in the rate-limits contract |
| key_hash | text | HMAC of the normalised identifier or the origin |
| failures | integer | Count within the current window |
| window_started_at | timestamptz | |
| blocked_until | timestamptz, null | Set when the limit is reached |
| | | Primary key (bucket, key_hash) |

Rows older than their window and not blocked are deleted by a scheduled job.

## Scheduled jobs (`pg_cron`)

| Job | When | Does |
|-----|------|------|
| purge-rate-limits | hourly | Delete rows whose window ended and which are not blocked |
| purge-tokens | daily | Delete tokens expired or used more than 7 days ago |
| purge-app-sessions | daily | Delete revoked sessions older than 30 days and sessions past every possible limit |
| purge-unconfirmed | daily | Delete auth users never confirmed 7 days after creation (decided: R-08, `brief.md` section 7). Cascades to profile, tokens, sessions |

## Relationships

```
auth.users (Supabase) 1 ── 1 profiles ── * account_tokens
                                       └─ * app_sessions
rate_limits  (standalone, keyed by hash)
```

## Creation order and the failure case

Sign-up creates the Supabase user first, then the profile. If the profile insert fails (for example two people
chose the same mobile number at the same moment and the unique index refuses the second), the new Supabase user is
deleted, nothing is emailed, and the person sees the "already registered" message for that field. A Supabase user
with no profile is treated as "no account" at sign-in and removed by the unconfirmed-account job.
