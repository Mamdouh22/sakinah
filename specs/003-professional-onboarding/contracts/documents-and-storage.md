# Contract: Documents and Storage

Identity documents are the most sensitive data the product holds (Constitution V). This contract fixes the bucket, the
upload path, the file checks, who may open a file, and how files are removed.

## The bucket

- One **private** Supabase Storage bucket, `application-documents`, created by the owner ([owner-setup.md](../owner-setup.md)).
- Bucket settings (a second lock beside our own checks): public **off**, file size limit **5 MB** (5 242 880 bytes),
  allowed types `image/jpeg`, `image/png`, `application/pdf`.
- Paths: `applications/<applicationId>/<documentId>`. Both ids are random UUIDs we mint. **No file name, person name or
  number appears in a path** (edge case: names never decide where a file is kept).
- The Storage secret key stays on the server (slice 002 R-12). No storage policies are used for access; the server
  decides (Constitution, "Authorisation lives in server code").

## Upload (three steps, research R-04)

1. `requestUploadSlots` (see [application-actions.md](application-actions.md)) returns, per file, a `slotId` and a
   one-time **signed upload address** for exactly one path.
2. The browser sends the file bytes to that address with a plain `fetch` `PUT`. It cannot write to any other path, and the
   address works once. The browser holds no key and no Supabase client. If the connection drops, nothing is saved: the
   form keeps the typed text and asks for the files again (edge case).
3. `submitApplication` / `resubmitApplication` / `reapplyApplication` claim the slots and **check each file by its real
   content** before saving anything.

Slice 002's rule "the browser never calls Supabase" is narrowed to: *the browser never holds a Supabase key or client; it
may send one file to one one-time address that our server issued.* Needs owner approval.

## File checks (`src/lib/onboarding/file-check.ts`, pure)

Input: the first bytes and the size of the stored file. Output: the real type, or a code.

| Check | Rule | Code |
|-------|------|------|
| Not empty | at least 1 byte | `file.empty` |
| Size | at most 5 242 880 bytes (exactly 5 MB passes, one byte over fails; the message shows the size) | `file.tooLarge` |
| Real type | starts `FF D8 FF` (JPG), `89 50 4E 47 0D 0A 1A 0A` (PNG) or `%PDF-` (PDF); a renamed file fails whatever its name or declared type | `file.wrongType` |
| PDF readable | no `/Encrypt` entry in the file and at least one `/Type /Page` object | `file.unreadable` (message: it cannot be read) |
| Declared type matches | the real type must equal the declared one; if not, the real one wins and the declared one is only compared for the message | none |

The stored `content_type` is the real type found, never the browser's claim. The checks live beside the other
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

The new file goes through a new slot. The old document row gets `removed_in_version`; its file stays so the admin's
history is whole. The applicant's screen lists only current documents. The old file is deleted only when its application
is deleted (the cascade and the outbox below).

## Removing files

| When | How |
|------|-----|
| An application or account is deleted (the 7-day unconfirmed purge, FR-027) | A trigger on `application_documents` queues each `storage_path` in `storage_deletions`, also for cascaded deletes |
| A submission fails after files were claimed | The compensation step queues those paths |
| An upload slot is never claimed (visitor left) | The sweep deletes the slot and its file 1 hour after issue |
| A file exists with no document row (a crash between upload and save) | The sweep deletes objects under `applications/` with no row and older than 24 hours |

`POST /api/internal/purge-storage` (hourly through `pg_cron` and `pg_net`) does all four. It checks
`Authorization: Bearer <INTERNAL_JOB_SECRET>` in constant time, answers 404 on any mismatch, deletes through the Storage
API in batches of 100, removes outbox rows only for files confirmed deleted (a missing file counts as deleted), and returns only counts. A file
that fails stays queued and `attempts` goes up.

## What is never stored, shown or sent

Permanent document addresses; file names; the contents of identity or licence numbers outside the owner's own screen
and the admin review screen; any of these in emails, logs, analytics, error messages or page source (US6 scenario 3).
Rejection reasons that contain private details are shown only on the applicant's own screen and in the email to their own
address (edge case).
