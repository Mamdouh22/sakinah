# Feature Specification: Professional Onboarding and Approval

**Feature Branch**: `003-professional-onboarding`

**Created**: 2026-12-13

**Status**: Draft (owner decisions recorded 2026-12-13, two rounds; no open question blocks planning; one dependency on a slice 002 amendment, see Assumptions)

**Input**: User description: "Slice 003: professional onboarding and approval. A person applies as a professional and completes the application. They submit required details and documents for review; documents are stored privately. The single Sakinah admin reviews each application and approves, asks for more information, or rejects it, with a reason stored. Approval status gates what the professional can do later. Notifications by email in Arabic and English. Out of scope: availability, discovery and booking, payments and receipts, commission and subscriptions (slice 4b), post-session."

**Rule sources**: `brief.md` (sections 2, 4.5, 6, 7, 8, 9, 12 items 6 and 9, 12a, 13), `commission.md` (sections 6, 6b), the constitution v1.0.0, and `specs/002-accounts-sign-in/spec.md` for conventions. Where this spec and `brief.md` differ, `brief.md` wins, **except** where the owner has recorded a decision below that changes a rule; the owner then copies those changes into `brief.md` (see Assumptions). Gaps still unresolved are under **Open Questions**.

**Terms used**: *Account role* means client, professional or admin (slice 002). *Account status* means the state of an account in this slice's flow: applicant, rejected, professional. *Professional type* means the brief's "professional role" (therapist or psychiatrist), chosen on the application; only therapist is selectable. These three are never mixed. *Applicant* and *rejected* are stored as `account_role` values (slice 002's role column), next to client, professional and admin.

## Clarifications

### Session 2026-12-13

- Q: How long does review take, given `brief.md` says one working day and the designs say two? → A: **One working day**, as in `brief.md` section 12 item 6. The designs' "two working days" wording is replaced; the difference is noted in Assumptions.
- Q: Is the licence number required at application? → A: **Optional.** The professional may enter a practice licence number. The admin checks it as part of the review. On approval the account is activated as a **verified professional** and a **verification badge** appears next to the professional's name. With no licence number, the account is still approved but shows no badge. The badge is removed if the account is later suspended or the licence is revoked.
- Q: Is "needs more information" kept as a review outcome? → A: **Yes.** It is a third outcome beside approve and reject.
- Q: How does a person apply, and when does the professional role exist? → A: The professional application is a **separate form** from client sign-up, as in the design. An existing client account **cannot convert** to a professional. The **professional role is granted only in server code, when the application is approved.**
- Q: When does an application become reviewable? → A: **Only after the applicant confirms their email.** An application whose email is never confirmed is removed, together with its documents, by the **existing 7-day cleanup from slice 002**.

### Session 2026-12-13 (round 2)

- Q: How does an applicant account fit the account roles? → A: Applying creates the account directly with an **applicant** status, which is neither the client role nor yet the professional role. While the status is applicant, signing in shows an **"application under review" page**, never an error or a blank page. On approval the status becomes **professional**. On rejection the status becomes **rejected** and the account is kept (see Assumptions). This **adds a fourth account status to slice 002's three roles**; slice 002 needs a follow-up amendment (see Dependencies and follow-ups).
- Q: May the admin approve when a licence number was entered but not verified? → A: **Yes.** The admin can approve normally without ticking the licence check. The professional is approved **without** the verification badge. The badge can be added only by a separate, later admin action that re-reviews and ticks the licence check; that action is out of scope here and is a follow-up, not a blocker.
- Q: Are specialties a fixed list or free text? → A: A **fixed, Sakinah-owned, bilingual list**, eight entries, **provisional** and subject to change by the content owner before launch (see the list under Requirements). Applicants cannot add their own.
- Q: What does the application cover? → A: **Only `brief.md` section 4.5 details**: identity and basic information, optional licence number, required documents, and specialties chosen from the list. Bio, public handle, pricing and policies are **out of scope** and move to the post-approval workspace slice.

### Session 2026-12-13 (planning decisions)

- Q: What is the size limit for application documents? → A: **4 MB per file** (changed from 5 MB at planning). The hosting platform rejects request bodies over 4.5 MB, and the owner chose to keep every file going through our own server rather than let the browser send files straight to Supabase. Receipts in a later slice keep their own 5 MB rule in `brief.md`.
- Q: What may an applicant change while the application needs more information? → A: Name, application details and documents. **Email and mobile number are not editable** in this slice.
- Q: Is there a maximum length for the full name? → A: **100 characters.** The name is a shared field, so the maximum also applies to slice 002's client sign-up (FR-005). Slice 002 had no maximum; this narrowly amends its name rule.
- Q: When is the slice 002 amendment built? → A: As **Stage 1 of this slice**, approved by the owner on 2026-12-13 (see Dependencies and follow-ups).
- Q: How is the 7-day purge related to stored files? → A: The 7-day account purge is **unchanged**. A separate **hourly file-deletion job** is allowed, because Supabase Storage blocks SQL deletes of stored files (owner approved 2026-12-13). See FR-027.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Apply as a professional (Priority: P1)

A therapist who wants to offer sessions on Sakinah opens the professional application, which is a separate form from client sign-up. They enter their account details and the application details, choose specialties from the list, upload their identity document and any certificates, optionally enter a practice licence number, accept the professional terms, and submit. They are told to check their email, and once the email is confirmed the application goes to review.

**Why this priority**: Without an application there is nothing to review. It is the entry point of the whole slice.

**Independent Test**: Submit a complete application in Arabic and in English. Confirm an account with the **applicant** status exists (not a client, not a professional), the application is stored, documents are stored privately, and the application is not reviewable until the email is confirmed.

**Acceptance Scenarios**:

1. **Given** a visitor on the professional application screen, **When** they submit a valid full name, email, Egyptian mobile number, password with matching confirmation, professional type, one or more specialties from the list, years of experience, one identity document, and the terms tick, **Then** an account with the **applicant** status and one application are created, and they see the slice 002 "check your email" screen. A licence number and certificates may be left out.
2. **Given** the application form, **When** it is shown, **Then** the professional type field is present with **therapist** the only selectable value. A submitted value other than therapist is refused by the server.
3. **Given** a submitted application, **When** it is stored, **Then** the account does **not** hold the professional role. The professional role is granted only when an admin approves (User Story 2). No form field, hidden field or request parameter can grant or influence any account role or status.
4. **Given** any public screen, **When** anyone uses it by any means, **Then** it can never produce a professional or admin account. Client sign-up (slice 002) is unchanged and cannot create an application or an applicant.
5. **Given** an identity document or certificate, **When** it is chosen, **Then** only JPG, PNG or PDF files up to 4 MB are accepted. A file whose real content is not one of those types is refused even if renamed. Each refusal shows its message below the field in the current language.
6. **Given** a licence number is entered, **When** it does not match the shared licence format (2 to 5 letters, optional dash, 3 to 8 digits), **Then** the field shows the shared message. If it is left empty, no message appears and the application is valid without it.
7. **Given** the specialties field, **When** it is shown, **Then** it offers only the fixed list, in the current language, and no way to type or add a specialty.
8. **Given** an email or mobile number already registered, **When** the form is submitted, **Then** the slice 002 "already registered" behaviour applies (message under the clashing field, links to sign in and reset password, resend confirmation when unconfirmed). No account or application is created.
9. **Given** a person who is signed in with a client account, **When** they open the professional application, **Then** they are told a client account cannot be turned into a professional application, and that applying needs an email address and mobile number not used by another account. No conversion is offered.
10. **Given** a signed-in applicant, rejected applicant or professional, **When** they open the professional application form, **Then** they are sent to their own area.
11. **Given** a visitor who leaves any required field empty, **When** they submit, **Then** each missing field shows its own message and nothing is stored.
12. **Given** a document upload that fails part way, **When** the person submits, **Then** no account, application or document row remains; unclaimed files are removed within about an hour.
13. **Given** a submitted application whose email is not yet confirmed, **When** it is stored, **Then** it is marked "waiting for email confirmation", is not shown to the admin as reviewable, and the one-working-day answer time has not started.

---

### User Story 2 - The admin reviews and decides (Priority: P1)

The Sakinah admin opens the internal applications screen, sees every reviewable application, opens one, reads the details, views the identity document, the certificates and, if given, the licence number, ticks the checks, and then approves, asks for more information, or rejects. A reason is required for anything other than approval and is stored.

**Why this priority**: Professionals cannot appear to clients until this exists; it is the gate that protects clients.

**Independent Test**: Submit three applications with confirmed emails. Approve one, send one back for more information, reject one with a reason. Confirm each decision, its reason, who decided and when are stored and visible, and that only the approved person now holds the professional role.

**Acceptance Scenarios**:

1. **Given** the signed-in admin, **When** they open the applications screen, **Then** they see all reviewable applications with applicant name, specialties, years of experience, status and submitted date, and can filter by status. Applications under review are shown first, oldest first.
2. **Given** an application, **When** the admin opens it, **Then** they see the applicant's details, the professional type applied for, whether a licence number was entered (and the number, if so, with the licence type the type requires), the history of earlier applications including how many times this person has been rejected before, and the identity document and any certificates.
3. **Given** the admin opens a document, **When** it displays, **Then** it is served through a short-lived link that stops working after a short time and cannot be shared as a permanent address.
4. **Given** an application under review, **When** the admin approves it, **Then** the **identity check** must be ticked. If a licence number was entered, a **licence check** is shown and may be ticked or left unticked; either way approval is allowed. Approval without the identity check ticked is refused with a message saying what is missing.
5. **Given** an approval, **When** it is saved, **Then**, in one step, the decision is stored, the account status becomes **professional** (the professional role is granted), the account is activated as an approved professional, and the approval time is stored. If any part fails, none of it takes effect.
6. **Given** an approval where a licence number was entered and the licence check is ticked, **When** it is saved, **Then** the verification badge applies to that professional. **Given** an approval with no licence number, or with a licence number whose check is left unticked, **Then** the professional is approved and shows no badge.
7. **Given** an application under review, **When** the admin chooses "needs more information", **Then** a reason is required and stored as a message to the applicant, the account stays an applicant, and the applicant is notified.
8. **Given** an application under review, **When** the admin rejects it, **Then** a reason is required and stored, the account status becomes **rejected** (the account is kept), no professional role is granted, and the applicant is notified.
9. **Given** a decision, **When** it is saved, **Then** the decision, the reason, the check results, the deciding admin and the time (UTC, shown in `Africa/Cairo`) are stored and cannot be edited afterwards. A later decision on the same person is a new record.
10. **Given** an application that already has a decision, **When** the admin (or a second admin session) tries to decide the same application again, **Then** the second attempt is refused with a message that it was already decided, and the first decision stands.
11. **Given** a signed-in client, applicant or professional, **When** they try to open the applications screen or any application document by link or by typing the address, **Then** access is refused on the server and they are sent to their own area.
12. **Given** an application whose email is not yet confirmed, **When** the admin opens the applications screen, **Then** that application is not listed as reviewable and cannot be decided.

---

### User Story 3 - The applicant follows and acts on the outcome (Priority: P1)

After confirming their email, the person can sign in at any time and see where their application stands: under review, needs more information, rejected, or approved. If more information is needed they update the application. If it was rejected they read the reason and may apply again.

**Why this priority**: An applicant who cannot see their status or fix a problem generates support work and abandons the product.

**Independent Test**: Take one application through each outcome. At each, sign in as the applicant and confirm the screen, the stored reason, and the available action.

**Acceptance Scenarios**:

1. **Given** an account with the **applicant** status and an application under review, **When** the person signs in, **Then** they see the **"application under review" page**, never an error and never a blank page. It shows the date received, the answer time of **one working day**, and the email address that will be notified. They cannot change the application while it is under review (see Open Question 4).
2. **Given** an application that needs more information, **When** the applicant signs in, **Then** they see the admin's message and an action to update the application. Updating lets them change their details and replace or add documents, then resubmit. The application returns to "under review" and the earlier message stays on record.
3. **Given** an account with the **rejected** status, **When** the person signs in, **Then** they see the reason and an action to apply again, and nothing from the workspace.
4. **Given** a rejected applicant who chooses to apply again, **When** they submit, **Then** a new application is created on the same account, using the application details only (the account details are not asked again), the account status returns to applicant, and there is no waiting time and no limit on the number of attempts. Because the email is already confirmed, the new application is reviewable at once. Earlier applications, decisions and reasons are kept and shown to the admin.
5. **Given** an approved application, **When** the person signs in, **Then** their account status is **professional** and they enter the professional workspace.
6. **Given** any status screen, **When** it is viewed, **Then** it names the professional by their professional type (never a hard-coded "therapist" for a type that may later be psychiatrist) and uses gender-neutral wording.
7. **Given** an applicant, **When** they sign out and in again on another device, **Then** they see the same current status page.
8. **Given** an account whose email is not yet confirmed, **When** the person tries to sign in, **Then** slice 002 applies: they are not let in, are told why, and are offered a resend.

---

### User Story 4 - Account status gates the professional area and sets the badge (Priority: P1)

The system uses the account status, on the server, to decide what a person may open. Only an account with the professional status reaches the workspace. An applicant or rejected applicant sees only their application status. A verification badge marks professionals whose licence the admin verified at approval.

**Why this priority**: Slice 002 deliberately left "what an unapproved professional sees" to this slice, and every later professional feature depends on one reliable gate.

**Independent Test**: With one account in each of the four states (applicant under review, applicant needing information, rejected, professional), open the professional landing page and a stand-in for a later workspace page directly by address. Only the professional gets in. Then check the badge for a professional with a verified licence, one with no licence number, one with an unverified number, and one who is later suspended.

**Acceptance Scenarios**:

1. **Given** an applicant (under review or needs more information) or a rejected applicant, **When** they open the professional area or any workspace page by link or typed address, **Then** they are shown their application status page instead. Nothing from the workspace is shown or returned.
2. **Given** a professional, **When** they sign in, **Then** they land in the professional workspace as defined in slice 002.
3. **Given** a decision of approval, **When** the person's next request arrives, **Then** the workspace is open to them without signing out.
4. **Given** later slices that add workspace pages and actions, **When** they are built, **Then** they use the one shared professional-area check; this slice provides it and a test proving it refuses every applicant and rejected account.
5. **Given** a professional approved with a verified licence, **When** their name is shown by this or a later slice, **Then** the verification badge appears next to it.
6. **Given** a professional approved with no licence number, or with an unverified number, **When** their name is shown, **Then** no badge appears, and nothing suggests that something is missing or wrong.
7. **Given** a professional who is later suspended, or whose licence is later revoked, **When** their name is shown, **Then** the badge is no longer shown, from the next request, without any other action.
8. **Given** an applicant or rejected account, **When** their status is read, **Then** they are not counted as verified, and no badge can be shown for them.

---

### User Story 5 - Email notifications in Arabic and English (Priority: P2)

The applicant receives an email when their application is approved, needs more information, or is rejected. The admin is told when a new application is waiting. Emails are in the applicant's language and gender-neutral.

**Why this priority**: The status page is the source of truth, so a missed email does not lose information, but the one-working-day promise only works if people are told.

**Independent Test**: Make each of the three decisions and submit an application in each language. Confirm one email per event, in the right language, with the reason where one exists.

**Acceptance Scenarios**:

1. **Given** an approval, **When** it is saved, **Then** one email goes to the applicant's account address saying the application was approved and how to sign in.
2. **Given** a "needs more information" decision, **When** it is saved, **Then** one email goes to the applicant containing the admin's message and a link to the update screen.
3. **Given** a rejection, **When** it is saved, **Then** one email goes to the applicant containing the reason and a link to apply again.
4. **Given** a new or resubmitted application with a confirmed email, **When** it becomes reviewable, **Then** one email goes to the admin address saying an application is waiting, with a link to the applications screen. The email carries no documents and no identity details.
5. **Given** an email that fails to send, **When** the decision is saved, **Then** the decision still stands, the failure is recorded, and the applicant sees the outcome on their status page. A failed email never blocks, reverses or repeats a decision.
6. **Given** any notification, **When** it is sent, **Then** it uses the applicant's preferred language (Arabic by default), gender-neutral wording, Western digits, and shows dates and times in `Africa/Cairo`.
7. **Given** any email in this slice, **When** it is read, **Then** it never contains a password, a document, a document link, or a licence or identity number.

---

### User Story 6 - Documents stay private (Priority: P2)

Identity documents and certificates are visible only to the person who uploaded them and the admin reviewing them. They are never public, never in a list of public links and never reachable by guessing an address.

**Why this priority**: Identity documents are the most sensitive data the product holds (constitution principle V). This is a safety rule, though the happy path works without it being tested.

**Independent Test**: Upload a document, then try to fetch it as a visitor, as a client, as a different applicant or professional, and as the owner. Only the owner and the admin succeed, and only through a short-lived link.

**Acceptance Scenarios**:

1. **Given** an uploaded document, **When** anyone other than its owner or the admin asks for it, **Then** the server refuses, whatever address or identifier they use.
2. **Given** a document link issued to the owner or the admin, **When** it is used after its short life has passed, **Then** it no longer works and a new one must be requested through a permitted session.
3. **Given** any screen, email, log line, error message or page source, **When** inspected, **Then** no permanent document address, no identity number and no licence number appears outside the owner's own screen and the admin review screen.
4. **Given** the applicant replaces a document while the application needs more information, **When** the new file is saved, **Then** the old file remains attached to the earlier version of the application for the admin's history and is not shown as current.
5. **Given** an application whose email was never confirmed, **When** the existing 7-day cleanup from slice 002 deletes the account, **Then** the application and its decisions are deleted with it, and every stored document file is queued and removed by the hourly file-deletion job (FR-027), with nothing left in storage once that job has run.

---

### User Story 7 - Every screen in Arabic or English on any device (Priority: P2)

Every screen in this slice (application form, application status pages, admin applications list and review screen, emails) appears in Arabic by default at `/`, in English at `/en`, mirrors correctly in each direction, and works at 360, 768 and 1280 pixel widths.

**Why this priority**: Required for every screen by the constitution, but the flow can be proven before layouts are finished.

**Independent Test**: Open each screen at the three widths in both languages. No horizontal page scroll, nothing clipped, all copy from the translation files, fields labelled, targets at least 44px.

**Acceptance Scenarios**:

1. **Given** any screen in this slice, **When** viewed at 360, 768 and 1280 widths in Arabic and English, **Then** there is no horizontal page scroll and nothing is clipped or overlapping.
2. **Given** the admin applications list at 360 width, **When** it is viewed, **Then** each row becomes a stacked card with the status at the top.
3. **Given** the upload fields, **When** used by touch, keyboard or screen reader, **Then** they are labelled, operable and announce the chosen file name, its size and any error.
4. **Given** any field error, **When** shown, **Then** it appears below the field after it is left or after a submit attempt, in plain gender-neutral language naming what to fix.
5. **Given** the specialties list, **When** shown in Arabic and in English, **Then** each entry appears in the current language with its other-language name taken from the same translation file.

---

### Edge Cases

- Two admin sessions decide the same application at the same moment: exactly one decision is stored, the other is refused (User Story 2 scenario 10).
- The account-status change to professional fails while the approval is being saved: neither the approval nor the status change takes effect, and the admin is told to try again.
- The applicant submits an update while the admin is deciding: updates are only possible in the "needs more information" state, so an under-review application cannot change under the reviewer.
- A file is renamed to look like a JPG but is not: refused. A PDF that is password protected or empty: refused with a message that it cannot be read.
- A file is exactly 4 MB: accepted. Slightly over: refused with the size in the message.
- The same document is uploaded twice, or two certificates share a name: both are stored as separate files; names never decide where a file is kept.
- The browser or connection drops during upload: no account, application or document row remains, and unclaimed files are removed within about an hour; the form keeps the typed text and asks only for the files again.
- A rejected person applies again: same account, same email and mobile; earlier applications stay as history; the status returns to applicant. No "already registered" message appears because they are signed in.
- An applicant never confirms their email: the account, application and documents are deleted at 7 days by the slice 002 cleanup, and the email and mobile number become free again.
- An existing client wants to apply: no conversion; they need an email and mobile number not used by another account (User Story 1 scenario 9).
- A licence number is entered but the admin does not verify it: approval is allowed, no badge is shown, and nothing tells clients anything is missing.
- No licence number was entered: approval is allowed, no badge is shown, no warning is shown to clients.
- The reviewer's reason contains the applicant's identity number or other private detail: it is shown only on the applicant's own screen and in the email to their own address; it is never logged.
- The admin approves while the applicant is signed in and on the status page: on the next request they enter the workspace without signing out.
- An approved professional later has an application action: not possible; a professional has no application action.
- A professional is later suspended or has the licence revoked: the badge disappears at once; what else they lose is decided with the suspension rules (Open Question 1).
- An applicant signs in at any stage: they always see a status page for their stage, never an error, a blank page or the workspace.
- The email provider is down at decision time: see User Story 5 scenario 5.
- Dates are shown as "Sunday 8 November" style in the current language, in `Africa/Cairo`, with Western digits; times are stored in UTC.

## Requirements *(mandatory)*

### Functional Requirements

**Applying**

- **FR-001**: The system MUST provide a professional application, separate from client sign-up, that creates in one step an account with the **applicant** status (not the client role, not the professional role) and an application waiting for email confirmation. Either the account, application and document rows are all saved, or none are; any stored file left unclaimed is removed within about an hour.
- **FR-002**: The application MUST collect only the details in `brief.md` section 4.5 plus the professional type: full name, email, Egyptian mobile number, password with confirmation, professional type, one or more specialties chosen from the fixed list (FR-002a), years of experience, one identity document, the acceptance of the professional terms and privacy policy, and, **optionally**, a practice licence number and certificates.
- **FR-002a**: Specialties MUST be chosen from one fixed, Sakinah-owned, bilingual list. Applicants MUST NOT be able to add or type a specialty. The list below is **PROVISIONAL**: the content owner may change names, order and entries before launch, and the list lives in the translation files so that a change needs no code change to rules.

  | # | English | Arabic |
  |---|---------|--------|
  | 1 | Individual therapy | علاج نفسي فردي |
  | 2 | Couples therapy | علاج نفسي للأزواج |
  | 3 | Family therapy | علاج أسري |
  | 4 | Child & adolescent therapy | علاج نفسي للأطفال والمراهقين |
  | 5 | Addiction treatment | علاج الإدمان |
  | 6 | Trauma & PTSD | علاج الصدمات |
  | 7 | Anxiety & depression | القلق والاكتئاب |
  | 8 | Career & life coaching | التدريب الحياتي والمهني |

  Psychiatric consultation was intentionally left out for now — only therapists can register at this stage, not psychiatrists; see `brief.md` section 6.

- **FR-003**: The professional type field MUST be present and MUST offer **therapist** only. The server MUST refuse any other value.
- **FR-004**: The professional role MUST be granted **only by server code, only at the moment an admin approves the application**, in the same step that stores the approval. No public form, field, hidden field, query value or request header MUST be able to set or change any account's role or status.
- **FR-004a**: While an account has the **applicant** status (or **rejected**, after a rejection) it MUST be able to sign in, see its own application status page, and perform its own application actions (update, apply again). It MUST NOT open the professional workspace or any other role's area. Signing in as an applicant MUST show the application status page ("application under review" while under review), never an error and never a blank page.
- **FR-005**: Every rule on the form (name, email, mobile, password, licence number, file type and size, text limits) MUST come from the shared validation module with messages in both languages. This slice MUST NOT define its own rules. Digits and mobile numbers follow the slice 002 normalisation. The full name has a **maximum of 100 characters**; it is a shared field, so the maximum also applies to slice 002's client sign-up.
- **FR-006**: Email and mobile uniqueness, the "already registered" message, rate limiting of attempts and the password digit conversion MUST behave exactly as in slice 002 (FR-003a, FR-005, FR-005a).
- **FR-007**: A signed-in client MUST NOT be able to turn their account into a professional application or professional account. Client sign-up MUST NOT be able to produce an application or an applicant.
- **FR-007a**: A signed-in applicant, rejected applicant or professional who opens the professional application form MUST be redirected to their own area.
- **FR-008**: One person can have several applications over time but at most one open application (waiting for email confirmation, under review, or needs more information) at once.

**Documents**

- **FR-009**: Identity documents and certificates MUST be accepted only as JPG, PNG or PDF, at most 4 MB each (4 194 304 bytes), judged by the file's real content and not only its name.
- **FR-010**: Documents MUST be stored in private storage with no public address. They MUST be served only through short-lived links issued after a server-side check that the requester is the owner or the admin.
- **FR-011**: A document MUST be linked to the application version it was submitted with. Replacing a document MUST NOT delete the earlier one while that earlier application version exists.
- **FR-012**: Document names, identity numbers and licence numbers MUST NOT appear in logs, error messages, analytics or emails. Document links MUST NOT be logged.

**Review**

- **FR-013**: The internal admin area MUST include an applications list and an application review screen. Neither is linked from any public screen (slice 002 FR-032).
- **FR-014**: The review screen MUST show the applicant's details, the professional type applied for, the licence number if one was entered (with the licence type the type requires), the documents, the history of earlier applications and decisions with a count of earlier rejections, and these checks: **identity matches the name**, and, **only when a licence number was entered**, **licence is valid for the professional type**.
- **FR-015**: The admin MUST be able to decide one of: **approve**, **needs more information**, **reject**. Approve MUST require the identity check to be ticked and MUST NOT require the licence check, even when a licence number was entered. Needs more information and reject MUST require a reason.
- **FR-016**: A decision record MUST store the decision, the reason (where required), the check results, the deciding admin, and the time in UTC. A decision record MUST NOT be edited or deleted after it is saved.
- **FR-017**: A decision MUST be applied once. A second decision on an application that already has one MUST be refused.
- **FR-018**: Every read and write in the applications list, review screen and document access MUST be authorised in server code for the admin role. Authorisation MUST NOT rely on database row rules or on hiding a link.

**Status, gating and the badge**

- **FR-019**: A person's application status MUST be exactly one of: **waiting for email confirmation**, **under review**, **needs more information**, **rejected**, **approved**. It is derived from their latest application. Only approved leads to the professional status.
- **FR-019a**: An account's status in this flow MUST follow the application: **applicant** from submission until a decision; **rejected** after a rejection; **professional** after an approval. A rejected account MUST be kept, not removed, so the person can apply again and the admin can see their history.
- **FR-020**: The system MUST provide one shared server-side check for the professional area. It MUST allow only an account with the professional status through and MUST show every applicant and rejected account the application status page instead of the workspace.
- **FR-021**: A status change MUST take effect on the person's next request without requiring sign-out.
- **FR-022**: Approval MUST, in one step with storing the decision, set the account status to professional, grant the professional role, activate the account as an approved professional and store the approval time. If any part fails, none of it takes effect.
- **FR-022a**: The **verification badge** MUST be shown next to a professional's name only when all of these hold: a licence number was entered, the admin's licence check was ticked at approval, the professional is not suspended, and the licence has not been revoked. A professional approved with no licence number, or with an entered number whose check was not ticked, MUST be approved with no badge.
- **FR-022b**: The badge MUST be worked out from the current state each time a name is shown, never copied. If the professional is later suspended or the licence is revoked, the badge MUST disappear from the next request without any other action. This slice defines these two states and the badge rule and proves it by test; the admin actions that set them are out of scope (Open Question 1).
- **FR-022c**: Adding the badge to a professional who was approved without it is a separate, later admin action that re-reviews and ticks the licence check. It is out of scope for this slice and is a follow-up, not a blocker. This slice MUST NOT offer it.
- **FR-023**: An applicant in "needs more information" MUST be able to update details and documents and resubmit, which returns the application to "under review" and keeps the earlier decision and message on record.
- **FR-024**: A rejected applicant MUST be able to apply again with no waiting period and no limit. Each attempt is a new application on the same account, which returns the account status to applicant.
- **FR-025**: A professional MUST NOT be able to submit a new application.
- **FR-026**: An application MUST become reviewable only once the applicant's email is confirmed. The one-working-day answer time starts at that moment. A new application by an already-confirmed account (after a rejection) is reviewable at once.
- **FR-027**: An application whose email is never confirmed MUST be removed, together with its decisions and every stored document file, after 7 days. The existing slice 002 daily purge of unconfirmed accounts is **unchanged**: it removes the account, application, versions, documents and decisions, and queues every stored file. A separate **hourly file-deletion job** is allowed to remove the queued files, because Supabase Storage blocks SQL deletes of stored files (owner approved 2026-12-13).

**Notifications**

- **FR-028**: The system MUST send one email to the applicant on each of: approved, needs more information (with the stored message), rejected (with the stored reason). It MUST send one email to the admin when an application becomes reviewable or is resubmitted.
- **FR-029**: Emails MUST be in the applicant's preferred language (Arabic by default), gender-neutral, with Western digits and times in `Africa/Cairo`.
- **FR-030**: A failed email MUST NOT change, block or repeat a decision. Failures MUST be recorded and the status page MUST remain the source of truth.
- **FR-031**: Notifications in this slice are by email only. No SMS or WhatsApp message is sent.

**Screens, language, time**

- **FR-032**: Every screen and email in this slice MUST take all copy from the translation files in Arabic and English, gender-neutral, Western digits, correct RTL and LTR, and MUST work at 360, 768 and 1280 widths with no horizontal page scroll, using only design-system tokens and components, labelled fields, keyboard operation, visible focus and touch targets of at least 44px.
- **FR-033**: Arabic is the default at `/` and English is at `/en`, as in the foundation slice.
- **FR-034**: The existing designs (`therapist-signup-web`, `therapist-pending-web`, `therapist-needs-info-web`, `therapist-rejected-web`, `therapist-approved-web`, `admin-applications-web`) are references for layout, copy and states only. Their feminine Arabic forms, "therapist"-only wording, the **"two working days"** wording, the free-text "+ new specialty" chip, and the statement that a missing licence is shown to the public MUST be replaced with neutral, type-aware wording from the Arabic copy guide, **one working day**, the fixed list, and no warning to clients. Layouts at 360 and 768 widths are not in the designs and MUST be defined as the design system's gap list records.
- **FR-035**: All timestamps MUST be stored in UTC and displayed in `Africa/Cairo` by zone name. This slice stores no money and no price.

**Tests**

- **FR-036**: The rules this slice adds MUST be covered by automated tests that run without the user interface: applicant status at application and no professional role granted then, the professional role granted only on approval and in the same step as the decision, refusal of every non-therapist professional type, a client unable to apply, the fixed specialty list with no free text, file type and size checks, document access by owner, admin and others, short-lived link expiry, approval requiring the identity check and not the licence check, licence optional, badge shown only when a licence number was entered and its check ticked, no badge for approval with no or unverified number, badge removed on suspension or licence revocation, reason required, decision applied once, status gate for every status, applicant sign-in showing the status page and never an error or blank page, rejected account kept and able to apply again, immediate effect of a status change, application not reviewable before email confirmation, re-application without limit, unconfirmed-account cleanup removing application, decisions and stored files, and email failure not changing a decision. Plus end-to-end tests (Chrome project) of apply, confirm, review and decide, update after "needs more information", re-apply after rejection, and the status gate.

### Key Entities

- **Applicant account**: an account created by the professional application, with the **applicant** status. It holds no professional role. It can sign in, see its own status page and act on its own application. After a rejection its status is **rejected**; after an approval it is **professional**. This is the fourth account status beside the three roles of slice 002.
- **Professional application**: one submission by one account. Holds the professional type, the chosen specialties, years of experience, the optional licence number, the documents, the status, the submitted time, and links to its decision. A resubmission after "needs more information" is a new version of the same application. A new attempt after rejection is a new application.
- **Specialty**: one entry of the fixed, provisional, bilingual list; an application refers to one or more.
- **Application document**: one file belonging to one application version, with its kind (identity or certificate), its type and size, and its private location. Never public.
- **Review decision**: one admin decision on one application: approve, needs more information, or reject, with reason, check results, the deciding admin and the time. Append-only.
- **Application status**: derived from the latest application: waiting for email confirmation, under review, needs more information, rejected, approved.
- **Professional record state**: whether the professional is suspended and whether the licence is revoked. Read, never copied, to decide the badge and, later, access.
- **Verification badge**: not stored; derived (FR-022a, FR-022b). Marks a professional whose entered licence the admin verified at approval.
- **Notification record**: one email sent or failed per event, so a failure is visible and nothing is sent twice.

### Out of Scope

- Availability, slots, days off and blocks; discovery, directory, public profile and booking; payments, receipts and the payment screen; commission, plans, subscriptions, statements and the billing page and its confirmation queue (slice 4b); post-session reviews, favorites and reminders.
- **Profile content beyond `brief.md` section 4.5.** Bio, public handle (`@handle`), pricing (individual and couple), cancellation and refund policies, and the other profile and settings fields (gender, session link, payment details) are **not collected in this application**. They move to the post-approval workspace slice.
- The professional workspace pages themselves (calendar, clients, profile editing, referral links, settings and policy text). This slice only gates them.
- The admin actions that suspend a professional or revoke a licence, and what a suspended professional can still do (Open Question 1). This slice defines only the badge rule that reacts to them.
- The separate later admin action that re-reviews a licence and adds the badge to a professional approved without it (FR-022c), including for a professional who adds a licence number after approval.
- Psychiatrist registration (the professional type exists in the model and review checklist; registration stays closed).
- Automated licence checking or delegating review to anyone outside the Sakinah team.
- Any change to a role or status through a public screen.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An applicant with their documents ready can complete and submit the application in under 8 minutes on a phone, not counting email delivery.
- **SC-002**: The admin can open an application, check the documents and record a decision in under 3 minutes.
- **SC-003**: 100% of applications that are decided have a stored decision, deciding admin, time and, where required, a reason; 0 decisions exist without them.
- **SC-004**: In testing, 100% of attempts by anyone other than the owner or the admin to fetch a document are refused, and 100% of document links stop working after their short life.
- **SC-005**: In testing, 100% of applicants (waiting for confirmation, under review, needs more information) and rejected accounts are shown the status page and receive no workspace content; 100% of professionals reach the workspace.
- **SC-006**: In testing, 0 accounts hold the professional or admin role through any public screen, form field or request, and 0 accounts hold the professional role without an approval decision on record.
- **SC-007**: 100% of decided applications have one email attempt recorded, in the applicant's language; a failed email never alters the decision in any tested case.
- **SC-008**: Every screen shows no horizontal page scroll and no clipped content at 360, 768 and 1280 widths in Arabic and English.
- **SC-009**: A rejected applicant can submit a new application the same day, with no limit on attempts, in 100% of tested cases.
- **SC-010**: The "under review" page and emails state an answer time of one working day, matching `brief.md` section 12 item 6, in both languages, and no screen or email says two working days.
- **SC-011**: In testing, 100% of approvals with a licence number and a ticked licence check show the badge; 0 approvals with no licence number or an unticked check show it; 100% of professionals who are suspended or have the licence revoked stop showing it from the next request.
- **SC-012**: In testing, 0 applications whose email is unconfirmed are listed to the admin, and 0 of their documents remain in storage after the 7-day purge and the next run of the hourly file-deletion job.
- **SC-013**: In testing, 100% of sign-ins by an applicant at every stage (under review, needs more information, rejected) show the matching status page, with 0 errors and 0 blank pages.
- **SC-014**: In testing, 100% of applications offer only the eight listed specialties, and 0 accept a typed one.

## Assumptions

- Slice 002 is complete: accounts, email confirmation, sign-in, session rules, the guard, the minimal landing pages and the daily cleanup of unconfirmed accounts exist. This slice builds on its shared validation module, phone normaliser, layout shell, translation setup, components and the Arabic copy guide.
- **Review time.** `brief.md` section 12 item 6 says one working day; the frozen designs say two working days on the sign-up and pending screens. The owner chose one working day (2026-12-13). The designs are not edited; this spec overrides their wording (FR-034).
- **Licence optional and the badge.** Owner decisions 2026-12-13. This refines `brief.md` sections 4.5 and 6, which list the licence as a field checked at review without saying it may be left empty, and the design, which also treats it as optional. "Approved professional" means an account with the professional status; the **badge** additionally means a licence verified at approval. Approval never depends on the licence check.
- **Role at approval.** Owner decision 2026-12-13. This agrees with `brief.md` section 2 ("account yes, after internal approval") and changes how slice 002's role list is used (see below).
- **A rejected account is kept.** `brief.md` section 12 item 6 says a rejected applicant may re-apply freely with no cooldown and no limit, and that the reviewer sees how many times they were rejected before. Neither is possible if the account is removed, so the account is kept in the rejected status. Neither `brief.md` nor the constitution says otherwise; this is an assumption, not an open question. Retention of the documents of a rejected application is Open Question 2.
- **Applicant stage states.** "Applicant" and "rejected" are both the applicant stage with the same access (own status page and application actions only). Whether "rejected" is stored as its own value or worked out from the latest application is left to planning; the behaviour in this spec is the same either way.
- **`brief.md` must be updated by the owner** to record the rule changes above (optional licence with the badge, role granted at approval, rejected account kept, specialties list, one working day on the designs), because the constitution (principle X) requires rules to change in the live rule files first. This spec does not edit `brief.md`.
- The single Sakinah admin account exists (provisioned by the owner outside any public screen). The model allows more than one admin; this slice does not limit the number.
- The application collects only the details in `brief.md` section 4.5 plus the professional type. Display name defaults to the full name.
- Rejection and "needs more information" reasons are free text written by the admin and displayed as written.
- The badge is shown wherever a professional's name is shown by this or a later slice; in this slice that is the professional's own workspace landing page and the admin review screen. Public display belongs to the directory and profile slices.
- The stack is the one already recorded in `brief.md` section 15 and the constitution (private storage for documents, Resend for email). **No new dependency is expected.** If planning finds one is needed, it is listed for the owner's approval before it is added.
- The professional terms and privacy pages are placeholders until privacy and retention are decided (`brief.md` section 12 item 9), as in slice 002.
- The admin's notification address comes from configuration, not from the database or from any public input.

### Dependencies and follow-ups

- **Dependency, slice 002 amendment (needed before this slice is built).** This slice adds a **fourth account status** (applicant, with rejected as its after-rejection state) to the three account roles introduced in slice 002 (client, professional, admin). Slice 002's **role list** (spec FR-027, the data model's role enum), its **sign-in landing logic** (the landing path for each role) and its **access guards** (the role check on every area) all assume exactly three roles and need a **follow-up amendment**: a landing path to the application status page, a guard that sends applicants and rejected accounts there, and the matching tests. **The amendment is scheduled as Stage 1 of this slice, approved by the owner on 2026-12-13**, because it changes a finished slice.
- **Follow-up, add the badge later.** A separate admin action to re-review a licence and add the badge to a professional approved without it (FR-022c). Not a blocker.
- **Follow-up, content owner.** Confirm or change the provisional specialties list before launch (FR-002a).
- **Follow-up, owner.** Update `brief.md` as listed in Assumptions.
- **Follow-up, suspension and revocation.** Define the admin actions and their effects (Open Question 1).

## Open Questions

Decided items are in **Clarifications** and are not repeated. The previous questions about the applicant state, an unverified licence, specialties and profile scope are closed. **No open question blocks planning**: each has a safe default that the plan can follow. The numbering below is new. Each question gives a recommended answer and the reason; until the owner decides, the spec assumes the recommendation.

| # | Topic | Blocks planning? |
|---|-------|------------------|
| 1 | Suspending a professional or revoking a licence | No |
| 2 | Retention of identity documents and certificates | No |
| 3 | Field limits not given in the brief | No |
| 4 | Edits and time limit while waiting | No |
| 5 | Which emails are sent | No |
| 6 | Language of the admin's reason | No |
| 7 | One admin or several | No |
| 8 | Acceptance of professional and commission terms | No |
| 9 | The approved page and the plan explanation | No |

**Q1. Who suspends a professional or revokes a licence, and what do they lose?**
Your decision removes the badge in both cases but nothing in the rules says how those states are set, or what a suspended professional can still open. This touches Constitution IV: a confirmed client session is never cancelled for a professional's status.
*Recommended:* this slice only defines the two states and the badge rule (FR-022b). The admin actions and the effect on the workspace are decided in a later slice, together with Constitution IV and billing. Until then the owner changes the state by hand in the database. *Reason:* the effects on confirmed sessions and clients interact with slices 2 to 4b and should not be guessed here.

**Q2. How long are identity documents and certificates kept, including those of rejected applications?**
`brief.md` section 12 item 9 (privacy and retention) is open and needs a lawyer.
*Recommended:* no automatic deletion in this slice other than the 7-day removal for unconfirmed applications. Documents stay while the account exists and are deleted with it; the owner records the final rule in the brief after legal advice. *Reason:* deleting evidence of a decision cannot be undone, while keeping it for now can be changed later, and the documents are private and reachable only by short links. Keeping the rejected account (see Assumptions) makes this question more visible, so it should be settled before launch.

**Q3. What are the field limits not given in the brief?**
Missing: range for years of experience, number of specialties, number of certificates, length of a reason.
*Recommended:* years of experience a whole number from 0 to 60; 1 to 5 specialties from the list; exactly 1 identity document; up to 5 certificates; a reason 10 to 500 characters. All set once in the shared validation module with messages in both languages. *Reason:* `brief.md` section 8 requires a minimum and maximum on every text field and gives none for these; these are ordinary and easy to change in one place.

**Q4. Can an applicant change or withdraw an application that is under review? Is there a time limit on "needs more information"?**
The brief is silent on both.
*Recommended:* no changes and no withdrawal while under review; changes allowed only in "needs more information"; no time limit on answering in the MVP. *Reason:* the reviewer must read a fixed set of documents; a time limit would add closing rules nobody has decided, and a slow applicant costs nothing.

**Q5. Which emails are sent?**
`brief.md` section 9 lists only approved, needs more information and rejected for the applicant, and nothing for the admin.
*Recommended:* send exactly those three, plus one email to the admin when an application becomes reviewable. No separate "application received" email (slice 002's confirmation email and the status page cover it). *Reason:* with one admin and a one-working-day promise, the admin must be told or the promise fails; extra applicant emails are not in the brief.

**Q6. In which language does the admin write a reason?**
The reason is free text and goes into the applicant's email and status page unchanged.
*Recommended:* the review screen shows the applicant's preferred language and the admin writes the reason in it; the reason is displayed exactly as written. *Reason:* it matches the brief's rule that authored content is shown as written, and avoids a translation feature.

**Q7. One admin or several?**
This request says "the single Sakinah admin"; `brief.md` says "internal team" and slice 002 allows several admins.
*Recommended:* build for one or more admins with no assignment or locking, record which admin decided, and rely on the "already decided" check (FR-017). *Reason:* the same code serves one admin today and a team later at no extra cost.

**Q8. Where are the professional terms and the commission terms accepted?**
The design has one tick for the professional terms and a statement that the data is true. `commission.md` section 9 item 7 says an accepted-terms timestamp is recorded at approval and re-confirmed when rates change.
*Recommended:* this slice stores the applicant's acceptance of the professional terms and privacy policy, and its time, at submission. Acceptance of commission terms and the default plan belong to slice 4b. *Reason:* commission is out of scope here and its wording is not final.

**Q9. Does the approved page explain the pricing plans?**
`commission.md` section 6 says the approval screen explains both plans.
*Recommended:* in this slice the approved page confirms approval and opens the workspace; slice 4b adds the plan text. *Reason:* the plan text states prices and rates, which are billing rules owned by 4b, and approval must not wait on them.
