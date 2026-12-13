# Contract: Documents and Storage

Identity documents are the most sensitive data the product holds (Constitution V). This contract fixes the bucket, the
upload path, the file checks, who may open a file, and how files are removed.

## The bucket

- One **private** Supabase Storage bucket, `application-documents`, created by the owner ([owner-setup.md](../owner-setup.md)).
- Bucket settings (a second lock beside our own checks): public **off**, file size limit **4 MB** (4 194 304 bytes),
  allowed types `image/jpeg`, `image/png`, `application/pdf`.
- Paths: `applications/<applicationId>/<documentId>`. Both ids are random UUIDs we mint. **No file name, person name or
  number appears in a path** (edge case: names never decide where a file is kept).
- The Storage secret key stays on the server (slice 002 R-12). No storage policies are used for access; the server
  decides (Constitution, "Authorisation lives in server code").

## Upload (two steps, research R-04; owner decision 2026-12-13: 4 MB, through our server)

Hosting limit: a request body over 4.5 MB is rejected, so **each file is sent in its own request** and a 4 MB file plus
its form overhead stays under it. The form fields and the files never travel together.

1. `POST /api/uploads` (route handler, `src/app/api/uploads/route.ts`) receives **one file** as `multipart/form-data`
   with `kind` (`identity` or `certificate`), `applicationId` and `locale`. It applies the limit (`upload_origin`),
   checks the signed-in status when there is a session, runs the file checks below on the real bytes, stores the file
   in the private bucket at its path, records a `pending_uploads` row and answers `{ ok: true, applicationId,
   uploadId, contentType, sizeBytes }` or `{ ok: false, code, retryInMinutes? }`. A bad file is never stored.
2. `submitApplication` / `resubmitApplication` / `reapplyApplication` receive the form fields and the **upload ids**
   (never bytes), claim each pending upload atomically, and save the document rows with the application.

The browser sends files only to our own `/api/uploads`. It holds no Supabase key, no Supabase client and no storage
address, so slice 002's rule "the browser never calls Supabase" is **unchanged**. No pre-signed upload address is used.
If the connection drops, nothing is saved: the form keeps the typed text and asks for the files again (edge case).

## File checks (`src/lib/onboarding/file-check.ts`, pure)

Input: the file's bytes (read in the upload route) and its size. Output: the real type, or a code.

| Check | Rule | Code |
|-------|------|------|
| Not empty | at least 1 byte | `file.empty` |
| Size | at most 4 194 304 bytes (exactly 4 MB passes, one byte over fails; the message shows the size) | `file.tooLarge` |
| Real type | starts `FF D8 FF` (JPG), `89 50 4E 47 0D 0A 1A 0A` (PNG) or `%PDF-` (PDF); a renamed file fails whatever its name or declared type | `file.wrongType` |
| PDF readable | no `/Encrypt` entry in the file and at least one `/Type /Page` object | `file.unreadable` (message: it cannot be read) |
| Declared type | the browser's claim is ignored; the real type decides | none |

The stored `content_type` is the real type found, never the browser's claim. The size is checked from the bytes
received, not from a header. The checks live beside the other
rules in the shared validation module (`validateFile`), with Arabic and English messages.

## Serving a file (`GET /api/documents/[documentId]`)

| Step | Rule |
|------|------|
| 1 | Read the signed-in account (`getCurrentAccount`). None: answer 404 |
| 2 | Load the document and its application. Missing: 404 |
| 3 | `authoriseDocumentAccess(account, document)` (pure): **admin**: allowed for every document, current or replaced. **Applicant or rejected owner**: allowed only for documents of their own applications that are **current** (not replaced). Everyone else (client, other applicant, professional, signed out): refused |
| 4 | A refusal answers the same 404 as a missing document, so ids cannot be probed |
| 5 | Ask Storage for a signed address valid for **60 seconds** (`DOCUMENT_LINK_SECONDS`, one constant) |
| 6 | Answer `302` to that address with `Cache-Control: no-store` and `Referrer-Policy: no-referrer` |

Nothing logs the document id, the path or the address (FR-012; the single logging function of slice 002 redacts them,
and a test feeds it a path and an address). The page that links to the route puts the link in an `<a>` that opens in a new
tab with `rel="noopener noreferrer"`; the address never appears in page source (it is only in the redirect).

## Replacing a document (needs more information)

The new file goes through `/api/uploads` and a new pending upload. The old document row gets `removed_in_version`; its file stays so the admin's
history is whole. The applicant's screen lists only current documents. The old file is deleted only when its application
is deleted (the cascade and the outbox below).

## Removing files

| When | How |
|------|-----|
| An application or account is deleted (the 7-day unconfirmed purge, FR-027) | A trigger on `application_documents` queues each `storage_path` in `storage_deletions`, also for cascaded deletes |
| A submission fails after files were claimed | The compensation step queues those paths |
| A pending upload is never claimed (visitor left) | The sweep deletes the row and its file 1 hour after upload |
| A file exists with no document row (a crash between upload and save) | The sweep deletes objects under `applications/` with no row and older than 24 hours |

`POST /api/internal/purge-storage` (hourly through `pg_cron` and `pg_net`, approved by the owner 2026-12-13) does all four. It checks
`Authorization: Bearer <INTERNAL_JOB_SECRET>` in constant time, answers 404 on any mismatch, deletes through the Storage
API in batches of 100, removes outbox rows only for files confirmed deleted (a missing file counts as deleted), and returns only counts. A file
that fails stays queued and `attempts` goes up.

## What is never stored, shown or sent

Permanent document addresses; file names; the contents of identity or licence numbers outside the owner's own screen
and the admin review screen; any of these in emails, logs, analytics, error messages or page source (US6 scenario 3).
Rejection reasons that contain private details are shown only on the applicant's own screen and in the email to their own
address (edge case).
