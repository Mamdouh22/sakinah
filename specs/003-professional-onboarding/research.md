# Research: Professional Onboarding and Approval

Decisions, each with the reason and what was rejected. Numbering is this slice's own (R-01 here is not slice 002's R-01;
slice 002's are written "slice 002 R-xx"). Two facts were checked on the web on 2026-12-13 and are marked **checked**.

## R-01. "Applicant" and "rejected" are two new values of `account_role`

**Decision**: Add `applicant` and `rejected` to the existing `account_role` enum. The column keeps its name `role`;
the docs say it holds "the role or status" and the spec's term for the extra values is *account status*. The
application's own state (waiting for email, under review, needs more information, rejected, approved) lives on the
application row ([data-model.md](data-model.md)).

**Why**: The spec leaves "stored as its own value or worked out from the latest application" to planning. Every guard,
the sign-in landing and the session rules already read `profiles.role` once per request. A new value there makes FR-021
(a status change takes effect on the next request) true by construction, and the compiler finds every `Record<Role, …>`
that needs a new row. Working it out from the latest application would add a query to each guard call and a second place
that decides who may enter the workspace.

**Alternatives**: (a) a separate `account_status` column: two columns to keep in step, and every guard reads both;
(b) derive from the latest application: extra query per request, and a missing application row would decide access;
(c) a single `applicant` value with "rejected" worked out from the application: the sign-in landing would then need the
application, breaking the "landing is a pure function of the role" rule of slice 002.

**Caution (migration)**: Postgres does not let a new enum value be *used* in the transaction that adds it, and the
project migrator applies the files together. So `0004_account_status_values.sql` contains only the two `ADD VALUE`
statements, and nothing else in that file or in the next one uses them as a literal default or in an index predicate.
Application code uses them only after the migration run. Task A-02 checks this in the PGlite harness first.

## R-02. The professional role is written in one function

**Decision**: `approveApplication` in `src/lib/onboarding/applications-repo.ts` is the only code that sets
`role = 'professional'`. `rejectApplication` is the only code that sets `rejected`; `submitApplication` and
`reapplyApplication` are the only code that set `applicant`; `src/lib/auth/accounts.ts` keeps writing `client` and
`scripts/create-admin.ts` keeps writing `admin`. A Vitest source scan (`roles-written-once.test.ts`, extending slice 002's
`roles.test.ts`) lists the allowed files by name and fails on any other write of a role value.

**Why**: FR-004 and SC-006. A test on the source is the cheapest way to make "no other path can grant it" a standing
fact rather than a review habit. The actions take no role from input; the form has no role field; the apply core reads
named fields only (same technique as slice 002's sign-up core).

## R-03. Application states, versions and "decide once"

**Decision**: One application row per attempt, with a stored `status` and a current `version_no`. Allowed moves are a
pure table in `src/lib/onboarding/status.ts`:

```
awaiting_email ──(email confirmed)──▶ under_review
under_review ──approve──▶ approved
under_review ──needs more info──▶ needs_info ──(applicant resubmits, new version)──▶ under_review
under_review ──reject──▶ rejected
```

A new attempt after a rejection is a **new application row** (version 1), created only when the account is `rejected`
and has no open application. At most one open application per account is enforced by a partial unique index on
`account_id` where `status` is `awaiting_email`, `under_review` or `needs_info` (FR-008).

"A decision is applied once" (FR-017): `review_decisions` has a unique key on `(application_id, version_no)`, and the
deciding transaction first locks the application row (`SELECT … FOR UPDATE`) and requires `status = 'under_review'`
and the `version_no` the admin was looking at. A second admin session loses on either check and gets "already decided".
A later decision on version 2 (after "needs more information") is a normal new row (spec scenario 9).

**Why stored `status`**: the partial unique index and the locking need a column. FR-019 says the person's status is
"derived from their latest application": the page reads the latest application row, which is the same thing. A test
proves the stored status always equals what the decisions imply.

## R-04. Files go through our own upload route, one per request, at most 4 MB (owner decision 2026-12-13)

**The problem (checked)**: Vercel Functions reject request bodies over **4.5 MB** with error 413
`FUNCTION_PAYLOAD_TOO_LARGE`. Next's default server-action body limit is 1 MB, which would fail even sooner. The first
plan proposed sending files straight to Supabase with pre-signed addresses so that 5 MB files would work. **The owner
chose the simpler option: lower the limit to 4 MB and keep every file going through our server**, so slice 002's rule
"the browser never calls Supabase" stays as it is. The pre-signed upload approach is **not** built.

**Consequence found while planning the simpler option**: the limit is per request, not per file. An identity document
plus up to five certificates of 4 MB each cannot travel in one submit request. So the files are sent **one per
request** to a route handler before the form is submitted.

**Decision** (full detail in [contracts/documents-and-storage.md](contracts/documents-and-storage.md)):

1. **Upload one file.** The form sends each chosen file to `POST /api/uploads` as `multipart/form-data` (a route
   handler, because server actions are capped at 1 MB by default). The route applies the `upload_origin` rate limit,
   checks the file's **real content** and its size (at most 4 194 304 bytes) on the bytes it received, stores it in the
   private bucket at `applications/<applicationId>/<uploadId>`, records a `pending_uploads` row with a 1-hour expiry,
   and returns the id. A bad file is refused at this point and never stored, so the person sees the error beside that
   field at once. The bucket also refuses anything over 4 MB or not JPG, PNG or PDF (a second lock).
2. **Submit.** `submitApplication` receives the form fields and the upload ids only. It claims each pending upload
   atomically, then creates the Supabase user, the profile, the application, its first version and the document rows in
   one database transaction. If anything fails it queues the claimed files for deletion and, if the user was already
   created, deletes the user (same compensation as slice 002's sign-up). So "either all exist or none do" (FR-001,
   scenario 12) holds, apart from files in a crash window, which the hourly sweep (R-06) removes.

**Why**: It keeps the browser away from Supabase entirely, adds no new platform behaviour, and still handles several
files. Visitors have no account, so a `pending_uploads` table is what ties a stored file to a submission that does not
exist yet.

**Alternatives**: (a) pre-signed direct upload: honours 5 MB but changes slice 002's rule; rejected by the owner; (b) all
files inside the submit request: fails once the files add up to more than 4.5 MB; (c) the 20 MiB Vercel beta: a beta flag
on the one flow that holds identity documents; (d) chunked uploads: reassembly and partial-file states, much more code;
(e) create the account first and upload as a signed-in applicant: breaks "all or none" and leaves half-made accounts.

## R-05. Serving a document

**Decision**: `GET /api/documents/[documentId]` is a route handler that (1) reads the signed-in account, (2) loads the
document and its application, (3) calls the pure `authoriseDocumentAccess(account, document)`, which allows the admin, or
the applicant who owns the application, and refuses everyone else with the same 404 whether the id exists or not, (4)
asks Storage for a **60-second signed address**, and (5) answers `302` to it with `Cache-Control: no-store` and
`Referrer-Policy: no-referrer`. It never streams the file (a response near 4 MB plus headers would sit too close to the same 4.5 MB host limit) and it
never logs the id, the path or the address. A replaced document stays reachable to the admin for the history view
(FR-011) and is not offered to the applicant as "current".

**Why 60 seconds**: long enough to open or download, short enough that a pasted address is useless (SC-004). The value
is one constant used by the code and the test, and goes into `brief.md` (Follow-ups).

## R-06. The 7-day cleanup must also remove stored files (needs a platform switch)

**The problem (checked)**: Supabase blocks plain SQL deletes on its storage tables ("Direct deletion from storage
tables is not allowed"); a delete that gets through leaves the file orphaned in the backing store. Files must be removed
through the Storage API. Slice 002's job deletes `auth.users` rows; the cascade removes our rows but would leave every
identity document in storage, breaking FR-027 and SC-012.

**Decision**:

- A database trigger on `application_documents` (fires on cascaded deletes too) writes each deleted `storage_path`
  into `storage_deletions` (the outbox).
- `POST /api/internal/purge-storage`, protected by a bearer secret (`INTERNAL_JOB_SECRET`, compared in constant time),
  reads a batch from the outbox, deletes the files through the Storage API, and removes the rows it succeeded on. A
  failed file stays in the outbox and is retried next run.
- The same route also runs the **sweep**: unclaimed `pending_uploads` older than 1 hour are deleted with their file; any
  object under `applications/` that has no document row and is older than 24 hours is deleted (covers a crash between
  upload and save).
- `pg_cron` calls the route once an hour through the `pg_net` extension (`net.http_post`), so scheduling stays on
  `pg_cron` as the constitution says. The secret and the address live in Supabase's Vault, not in a file.

**Alternatives**: (a) Vercel Cron: simple, but a second scheduler beside `pg_cron` and a constitution deviation;
recorded as the fallback if the owner prefers it; (b) have the 7-day job call the Storage API from SQL: not possible
without `pg_net` anyway, and it would couple deletion of the account to a network call; (c) a sweep alone, no outbox: a
sweep compares two lists and is slower and easier to get wrong than recording deletes as they happen.

The existing `purge-unconfirmed` SQL is **not changed**; the trigger makes it correct for stored files.

## R-07. One transaction for a decision; emails after the response

**Decision**: `decideApplication` runs one database transaction: lock the application row; check state and version;
insert the `review_decisions` row; update the application status; for approval also set `profiles.role = 'professional'`
and insert `professional_accounts`; for rejection set `profiles.role = 'rejected'`; insert the `notification_records`
row (state `queued`). Any failure rolls back all of it (FR-022, edge case "the status change fails"). Only after the
transaction commits does `after()` send the email and update the record to `sent` or `failed`. A failed email never
touches the decision (FR-030), and a unique key `(event, application_id, version_no)` makes "one email per event"
true even if the code is run twice.

`review_decisions` is append-only: a trigger refuses any `UPDATE`. Deletion is not blocked by a trigger because the
7-day purge removes unconfirmed accounts by cascade; no application code deletes a decision, and a source scan test
proves that.

**Known limit**: if the server stops between commit and send, the record stays `queued` and nothing resends it
(sending again would break "never repeats"). The status page is the source of truth (FR-030). A later admin "send
again" action is a follow-up (Finding 6).

## R-08. Making an application reviewable at email confirmation

**Decision**: `confirmEmailCore` (slice 002) gains one injected step, `afterConfirmed(accountId)`, called after the
Supabase confirmation succeeds. It calls `makeReviewable`, which in one transaction moves `awaiting_email` →
`under_review`, sets `reviewable_at`, and inserts the admin notification record. It does nothing for accounts with no
application, so client confirmation is unchanged.

**Self-heal**: If the Supabase confirmation succeeds and our update does not (network), the applicant would sit in
"waiting for email" forever. Sign-in is only possible once confirmed, so the application status page calls the same
idempotent `makeReviewable` when it finds `awaiting_email` for a signed-in account. This cannot create a duplicate admin
email because of the notification key in R-07.

## R-09. Validation additions (one module)

New rules go into `src/lib/validation` with codes and both-language messages, using the limits the spec recommends in
Q3 (the owner confirms them; they live in one constants file):

| Rule | Limit | Codes |
|------|-------|-------|
| Licence number (optional) | empty is valid; else `^[A-Za-z]{2,5}-?[0-9]{3,8}$`; Arabic-Indic digits converted; stored upper case | `licence.invalid` |
| Years of experience | whole number 0 to 60 | `years.invalid` |
| Specialties | 1 to 5 codes, each from the fixed list | `specialties.required`, `specialties.tooMany`, `specialties.unknown` |
| Professional type | `therapist` only on this form | `professionalType.invalid` |
| Reason (needs info, reject) | 10 to 500 characters | `reason.tooShort`, `reason.tooLong` |
| Identity document | exactly 1 | `file.required` |
| Certificates | up to 5 | `certificates.tooMany` |
| Any file | JPG, PNG or PDF; 1 byte to 4 MB (4 194 304); real content matches | `file.wrongType`, `file.tooLarge`, `file.empty`, `file.unreadable` |

The existing rule registry takes one string, so the specialties rule takes the comma-joined codes, and file rules take a
small metadata object through a sibling function `validateFile` in the same module (no rule is defined outside it).
Digits and mobile numbers keep slice 002's normalisation.

## R-10. No new package

- **File type by content**: JPG begins `FF D8 FF`, PNG `89 50 4E 47 0D 0A 1A 0A`, PDF `%PDF-`. About 40 lines in
  `file-check.ts`. A package such as `file-type` was considered and not added.
- **PDF "password protected or empty"**: a text scan of the file for the `/Encrypt` marker and for at least one page
  object. It is a heuristic and can miss a rare construction; the admin sees the file anyway. A PDF library was
  considered and not added.
- **Specialty picker and multi-file list**: built from the design system's Checkbox and FileUpload parts (gaps G40,
  G41); no component library.

## R-11. Configuration and limits

New environment variables (placeholders only in `.env.example`, values only in `.env.local`):
`ADMIN_NOTIFICATION_EMAIL` (spec: the admin address comes from configuration) and `INTERNAL_JOB_SECRET` (protects the
drain route). The bucket name is a constant, not a secret. New rate-limit buckets in the existing `rate_limits` table,
same shape as slice 002: `apply_origin` 10 submissions per 60 minutes (block 60), `apply_clash_origin` 10 per 60 (block
60), `upload_origin` 40 file uploads per 60 minutes (block 60). The same "already registered" wording and neutral behaviour
as sign-up apply to a clash (FR-006).

## R-12. Testing and the single-worker rule

Pure rules and PGlite repository tests carry the business rules (FR-036). Storage is an interface with an in-memory fake,
and email uses the existing dev-file transport, so unit tests need no network. The e2e specs use Chromium only
(`--project=chromium`). Any spec that signs in as more than one role (apply → confirm → admin decides → applicant sees
the outcome) is named in `MULTI_ROLE_SPECS` so it runs in the single-worker `chromium-multi-role` project (slice 002
R-18). A single-role spec such as the apply form alone stays in the normal project. Slice 002's known network
flakiness (its backlog B-01) can also hit these specs; the plan does not change that.

## Spec open questions: defaults this plan follows

| Q | Default followed |
|---|------------------|
| 1 Suspension | Only the two stored states and the badge rule; owner edits the state by hand until a later slice |
| 2 Retention | No deletion except the 7-day rule; documents kept with the account |
| 3 Limits | As R-09 |
| 4 Edits while waiting | No edits and no withdrawal under review; edits only in needs-info; no time limit |
| 5 Emails | Three to the applicant, one to the admin; no "received" email |
| 6 Reason language | Review screen shows the applicant's language; reason shown as written |
| 7 Admins | One or more, no assignment, no locking; "already decided" check |
| 8 Terms | Professional terms and privacy acceptance stored at submission; commission terms are slice 4b |
| 9 Approved page | Confirms approval and opens the workspace; plan text is slice 4b |
