# Contract: Application Operations

Server actions in `src/lib/onboarding/actions.ts`. The browser sends form fields and upload-slot ids, never a role, a
status, a decision outcome id or a storage path of its own choosing. Every operation validates through the shared
validation module, authorises on the server, and returns `{ ok: true, … } | { ok: false, code, field?, retryInMinutes? }`.
Codes map to messages in `messages/{ar,en}.json` (namespaces `apply`, `application`, `adminApplications`, or
`validation` for field rules). Results carry codes, never the typed values.

## requestUploadSlots (visitor or signed-in applicant)

Input: `files`: a list of `{ kind: "identity" | "certificate", declaredType, declaredSize }`, `applicationId?` (only when
adding to the same submission), `locale`.

Steps: limits first (`upload_slot_origin`) → validate each entry (type in the list, size 1 byte to 5 MB, at most 1
identity and 5 certificates in total for this submission) → for a signed-in caller, check the status allows uploading
(role `applicant` with application `needs_info`, or role `rejected` re-applying) → mint ids → store slots →
ask Storage for one-time signed upload addresses → return them.

| Outcome | Result |
|---------|--------|
| A file fails a rule | `file.wrongType`, `file.tooLarge`, `file.empty`, `certificates.tooMany`, `file.required`, with the index of the file |
| Limit hit | `auth.paused` with `retryInMinutes: 60` |
| Success | `{ ok: true, applicationId, slots: [{ slotId, uploadUrl }] }` |

## submitApplication (visitor, the public form)

Input: `fullName`, `email`, `mobile`, `password`, `passwordConfirm`, `professionalType`, `specialties` (codes),
`yearsOfExperience`, `licenceNumber?`, `acceptTerms`, `applicationId`, `identitySlotId`, `certificateSlotIds[]`,
`locale`. **No role or status field is read.** Anything extra is ignored.

Steps, in order, each before the next:

1. Validate every field (shared module). A failure is not counted against any limit.
2. Limits (`apply_origin`, `apply_clash_origin`). Paused: stop, nothing looked up.
3. Clash check on lowercase email and normalised mobile, exactly as slice 002 sign-up (all four cases); a clash counts
   for `apply_clash_origin`, answers `auth.emailTaken` / `auth.mobileTaken`, and creates nothing.
4. Claim every slot atomically (unclaimed, unexpired, same `applicationId`). Any slot failing: stop.
5. Read each stored file and check its real content (`file-check.ts`). A bad file: delete it, release nothing else,
   return `file.*` with the file's index.
6. Create the Supabase user (email not confirmed), then in **one transaction** the profile with role `applicant`, the
   application (`awaiting_email`), version 1, the document rows and `terms_accepted_at`.
7. Create the confirmation token and queue slice 002's confirmation email after the response. Return the check-email state.

On any failure after step 4: queue the claimed files' paths in `storage_deletions`, delete the Supabase user if it was
created, and return `auth.genericError`. Nothing half-made remains (FR-001, scenario 12).

| Outcome | Result |
|---------|--------|
| Field invalid | `required`, `name.*`, `email.invalid`, `mobile.invalid`, `password.*`, `password.mismatch`, `licence.invalid`, `years.invalid`, `specialties.*`, `professionalType.invalid`, `file.required`, `terms.required` |
| Email or mobile already registered | `auth.emailTaken`, `auth.mobileTaken` (slice 002 behaviour and links) |
| Signed-in caller | Not offered: the page redirects first. If a signed-in request arrives anyway: `apply.alreadySignedIn`, nothing created |
| Success | `{ ok: true, email }` → the slice 002 "check your email" screen |

## resubmitApplication (signed-in applicant, status "needs more information")

Input: `applicationId`, optional changed `fullName`, `specialties`, `yearsOfExperience`, `licenceNumber`, replacement
`identitySlotId?`, added `certificateSlotIds[]`, `removeDocumentIds[]`.

Guard: role `applicant` and the account's latest application is `needs_info` and is `applicationId`. Anything else:
`application.notEditable` (an application under review cannot change under the reviewer, edge case).

One transaction: lock the application; add version `n+1` with the new details; set `removed_in_version` on replaced or
removed documents (they stay); insert the new documents; status `under_review`; `current_version` = `n+1`; notification
`application_ready` for the new version. The earlier decision and message stay on record (FR-023).

Email address and mobile number are **not** editable here (Finding 5).

## reapplyApplication (signed-in, role `rejected`)

Input: the application details only (no account details are asked again): `professionalType`, `specialties`,
`yearsOfExperience`, `licenceNumber?`, `acceptTerms`, `applicationId`, `identitySlotId`, `certificateSlotIds[]`.

Guard: role `rejected` and no open application. One transaction: new application (`under_review`, `reviewable_at` now,
because the email is already confirmed), version 1, documents, `profiles.role` → `applicant`; notification
`application_ready`. No waiting period and no attempt limit (FR-024); the rate limit of `apply_origin` still applies as
abuse protection and is generous enough that it cannot be hit by a person re-trying a bad scan.

## listApplications (admin)

Guard: `requireRole(["admin"])` inside the action. Input: `status?` filter. Returns applications whose status is not
`awaiting_email`, with applicant name, specialties, years, status, submitted date; `under_review` first, oldest
`reviewable_at` first. Never returns documents, identity numbers or licence numbers (the list shows only "licence entered:
yes or no").

## getApplicationForReview (admin)

Guard as above. Returns the current version's details; licence number and the licence type the professional type needs;
the document list (ids, kind, type, size, current or replaced); the history of earlier applications and decisions with
the count of earlier rejections. Documents are opened only through `GET /api/documents/[id]`.

## decideApplication (admin)

Input: `applicationId`, `versionNo`, `decision` (`approve` | `needs_info` | `reject`), `identityCheck`,
`licenceCheck?`, `reason?`.

Guard: `requireRole(["admin"])` inside the action; the deciding admin id comes from the session, never from input.

| Rule | Code |
|------|------|
| `approve` without `identityCheck` | `review.identityCheckRequired` |
| `approve` with a licence number and `licenceCheck` unticked | allowed; no badge |
| `needs_info` or `reject` without a reason of 10 to 500 characters | `reason.tooShort` or `reason.tooLong` |
| Application is not `under_review`, or `versionNo` is not the current version, or a decision for that version exists | `review.alreadyDecided` (first decision stands) |
| Application email unconfirmed (`awaiting_email`) | `review.notReviewable` |
| Any part of the transaction fails | `review.tryAgain`; nothing changed |

Success: `{ ok: true }`. After the commit, the matching notification is sent after the response (R-07 of the research
file). The transaction contents per decision are the rows of "State changes in one place" in the data model.

## Operations that do not exist (on purpose)

- No operation sets a role or status from input.
- No operation edits or deletes a decision.
- No operation suspends a professional, revokes a licence, or adds the badge later (spec FR-022c, Open Question 1).
- No professional can submit an application (FR-025): `resubmitApplication` and `reapplyApplication` refuse any role
  other than the one they name.
