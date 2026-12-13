# Data Model: Professional Onboarding and Approval

All times are `timestamptz` (UTC). Every new table has row security **on with no policies** (deny-all for the Supabase
public interface); the app connects with its own server connection, as in slice 002. No table stores a password, a
readable token, a file name, or a file's bytes. Money: none.

## Account status values (amends slice 002 `account_role`)

`account_role` becomes: `client`, `applicant`, `rejected`, `professional`, `admin`. The column on `profiles` keeps the
name `role`.

| Value | Written by | Meaning |
|-------|-----------|---------|
| `client` | public client sign-up | Slice 002, unchanged |
| `applicant` | the apply and re-apply cores only | Has an application from submission until a decision; no professional role |
| `rejected` | the reject decision only | The latest application was rejected; account kept; may apply again |
| `professional` | `approveApplication` only | Approved. Holds the professional role |
| `admin` | the owner's script only | Slice 002, unchanged |

Moves: *(new)* → `applicant` (apply) · `applicant` → `professional` (approve) · `applicant` → `rejected` (reject) ·
`rejected` → `applicant` (apply again). `applicant` stays `applicant` on "needs more information". No move leaves
`professional`, `client` or `admin` in this slice. `applicant` and `rejected` share one area (`/application`).

## professional_applications

One row per attempt by one account.

| Field | Type | Rules |
|-------|------|-------|
| id | uuid, primary key | Minted before the row exists (it is part of the storage path, [contracts](contracts/documents-and-storage.md)) |
| account_id | uuid, not null | Foreign key to `profiles(id)`, delete cascade |
| professional_type | enum `professional_type` (`therapist`, `psychiatrist`), not null | The form only offers and the server only accepts `therapist`; the enum holds both so adding psychiatrists is configuration (brief section 6) |
| status | enum `application_status`, not null | `awaiting_email`, `under_review`, `needs_info`, `rejected`, `approved` |
| current_version | integer, not null | Starts at 1; the version the admin reviews |
| created_at | timestamptz | Submission time |
| reviewable_at | timestamptz, null | Set when the status first becomes `under_review`. The one-working-day answer time counts from here |
| decided_at | timestamptz, null | Set on approve or reject |
| updated_at | timestamptz | |

Constraints (hand-written, `0006`): a **partial unique index** on `account_id` where `status` is `awaiting_email`,
`under_review` or `needs_info` (at most one open application, FR-008). Index on `(status, reviewable_at)` for the admin
list (under review first, oldest first). Index on `account_id`.

Status derivation (FR-019): a person's application status is the `status` of their latest application by `created_at`.

## application_versions

The details as they stood at one submission. A resubmission after "needs more information" adds a version.

| Field | Type | Rules |
|-------|------|-------|
| application_id | uuid | Foreign key, delete cascade |
| version_no | integer | Primary key with `application_id`; 1, 2, … |
| full_name | text, not null | Check: at most 100 characters (owner decision 2026-12-13; the shared name rule also gets this maximum, so client sign-up shares it). The name at that submission (the profile name can change on update; history keeps both) |
| years_of_experience | smallint, not null | Check 0 to 60 |
| specialty_codes | text[], not null | Check: 1 to 5 entries. Each entry validated against the fixed list in server code (the list is in code and translations, not a table: a change needs no migration, FR-002a) |
| licence_number | text, null | Optional. Stored upper case. Check against the licence pattern when not null. Never in logs or emails |
| terms_accepted_at | timestamptz, not null | Professional terms and privacy acceptance (Q8) |
| submitted_at | timestamptz, not null | |

## application_documents

| Field | Type | Rules |
|-------|------|-------|
| id | uuid, primary key | Same id as the pending upload it came from; also the last part of the storage path |
| application_id | uuid, not null | Foreign key to `professional_applications`, delete cascade |
| kind | enum `document_kind` (`identity`, `certificate`) | |
| storage_path | text, not null, unique | `applications/<application_id>/<id>` in the private bucket. Names never decide the path (edge case) |
| content_type | text, not null | Check: `image/jpeg`, `image/png` or `application/pdf`; the value found by reading the file, not the one the browser sent |
| size_bytes | integer, not null | Check 1 to 4 194 304 (4 MB) |
| added_in_version | integer, not null | The version that attached it |
| removed_in_version | integer, null | Set when a later version replaces or drops it. **Current** documents are those with this null. A version v shows documents with `added_in_version <= v` and (`removed_in_version` is null or `> v`) |
| created_at | timestamptz | |

No file name is stored: the browser shows the chosen name while choosing, and the admin and applicant screens show
"Identity document" or "Certificate 2" with type and size (FR-012). Constraint: one current `identity` document per
application (partial unique index where `kind = 'identity'` and `removed_in_version` is null). A trigger on delete
copies `storage_path` to `storage_deletions` (below), including deletes caused by a cascade.

## review_decisions

Append-only.

| Field | Type | Rules |
|-------|------|-------|
| id | uuid, primary key | |
| application_id, version_no | uuid, integer | Foreign key to `application_versions`; **unique together** (a version is decided once, FR-017) |
| decision | enum `review_decision` (`approve`, `needs_info`, `reject`) | |
| reason | text, null | Check: required (10 to 500 characters) when `decision` is not `approve`; null on `approve` |
| identity_check | boolean, not null | Check: must be true when `decision = 'approve'` |
| licence_check | boolean, null | Null when the version has no licence number. When there is one it may be true or false on any decision; approval does not need it (FR-015) |
| decided_by | uuid, not null | Foreign key to `profiles(id)`, **restrict** (an admin account with decisions is not deleted) |
| decided_at | timestamptz, not null | |

A `BEFORE UPDATE` trigger raises an error: a decision is never edited. Later decisions on the same person are new rows.
The reason is free text shown as written, only to the applicant on their own screen, in the email to their own address,
and to the admin; never logged.

## professional_accounts

The "professional record state" (spec Key Entities). One row per approved professional.

| Field | Type | Rules |
|-------|------|-------|
| account_id | uuid, primary key | Foreign key to `profiles(id)`, delete cascade |
| approval_decision_id | uuid, not null | Foreign key to `review_decisions(id)` |
| approved_at | timestamptz, not null | |
| suspended_at | timestamptz, null | Set by hand until a later slice adds the admin action (Q1) |
| licence_revoked_at | timestamptz, null | Same |

**Verification badge: not stored.** `hasVerificationBadge` (pure, `badge.ts`) is true only when all hold, read from
current rows each time: the approving decision has `licence_check = true`; the approved version has a licence number;
`suspended_at` is null; `licence_revoked_at` is null. Applicant, rejected and client accounts have no
`professional_accounts` row and so can never show a badge (US4 scenario 8).

## pending_uploads

A file that our upload route has already received, checked by its real content and stored, but that no submitted
application owns yet (R-04). Visitors have no account, so there is no profile link. (Replaces the `upload_slots` table of
the first plan: with files going through our server there is no signed address to issue.)

| Field | Type | Rules |
|-------|------|-------|
| id | uuid, primary key | Becomes the document id |
| application_id | uuid, not null | Minted by the form with its first file; all files of one submission share it. Not a foreign key (the application may not exist yet) |
| account_id | uuid, null | Set when uploaded by a signed-in applicant (update, re-apply); null for a visitor |
| kind | enum `document_kind` | |
| content_type | text, not null | Check: `image/jpeg`, `image/png` or `application/pdf`; the real type found by the upload route |
| size_bytes | integer, not null | Check 1 to 4 194 304 |
| expires_at | timestamptz, not null | Upload time + 1 hour |
| claimed_at | timestamptz, null | Set once, atomically, when a submission claims it |
| created_at | timestamptz | |

A pending upload can be claimed once, before it expires, by a submission carrying its `application_id` (and, for a
signed-in upload, its `account_id`). Unclaimed rows and their files are removed by the sweep (R-06).

## notification_records

| Field | Type | Rules |
|-------|------|-------|
| id | uuid, primary key | |
| event | enum `notification_event` | `application_ready` (to the admin), `application_approved`, `application_needs_info`, `application_rejected` (to the applicant) |
| application_id, version_no | uuid, integer | **Unique together with `event`**: one email per event |
| status | enum `queued`, `sent`, `failed` | |
| failure_code | text, null | A short code, never the provider's message or the address |
| language | text | `ar` or `en`, from the applicant's preferred language; the admin email uses Arabic |
| created_at, sent_at | timestamptz | |

No address, reason, document or number is stored here; the email is built from the application at send time.

## storage_deletions

The outbox for removing stored files (R-06).

| Field | Type | Rules |
|-------|------|-------|
| id | uuid, primary key | |
| storage_path | text, not null | Written by the delete trigger on `application_documents`, and by the compensation steps of apply and resubmit |
| queued_at | timestamptz | |
| attempts | integer | Incremented on each failed try |

## Scheduled jobs (`pg_cron`, file `0007`)

| Job | When | Does |
|-----|------|------|
| purge-storage | hourly | `net.http_post` to `/api/internal/purge-storage` with the bearer secret from Vault: drains `storage_deletions`, sweeps unclaimed pending uploads and unreferenced objects |

The slice 002 job `purge-unconfirmed` is unchanged. Its cascade now also deletes applications, versions, documents and
decisions of an unconfirmed account (FR-027), and the trigger queues every stored file for removal.

## Relationships

```
auth.users 1 ── 1 profiles ── * professional_applications ── * application_versions ── 0..1 review_decisions
                    │                       └── * application_documents ─(trigger)─▶ storage_deletions
                    └── 0..1 professional_accounts ── 1 review_decisions (the approving one)
pending_uploads, notification_records, storage_deletions: standalone
```

## State changes in one place

| Event | application.status | profiles.role | Other writes |
|-------|--------------------|---------------|--------------|
| Visitor submits | `awaiting_email` | `applicant` | profile, version 1, documents, pending uploads claimed |
| Email confirmed | `under_review` | unchanged | `reviewable_at`; notification `application_ready` |
| Admin approves | `approved` | `professional` | decision, `professional_accounts`, `decided_at`; notification `application_approved` |
| Admin needs info | `needs_info` | unchanged (`applicant`) | decision with reason; notification `application_needs_info` |
| Applicant resubmits | `under_review` | unchanged | `current_version` + 1, new version, documents replaced; notification `application_ready` |
| Admin rejects | `rejected` | `rejected` | decision with reason, `decided_at`; notification `application_rejected` |
| Rejected person applies again (confirmed account) | new application `under_review` | `applicant` | new row, version 1, documents; notification `application_ready` |
| 7 days, email never confirmed | (deleted) | (deleted) | cascade; every file queued in `storage_deletions` |

Each row of this table is one transaction.
