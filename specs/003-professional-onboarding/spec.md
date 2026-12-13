# Feature Specification: Professional Onboarding and Approval

**Feature Branch**: `003-professional-onboarding`

**Created**: 2026-12-13

**Status**: Draft (owner decisions recorded 2026-12-13; four open questions still block planning)

**Input**: User description: "Slice 003: professional onboarding and approval. A person applies as a professional and completes a professional profile. They submit required details and documents for review; documents are stored privately. The single Sakinah admin reviews each application and approves, asks for more information, or rejects it, with a reason stored. Approval status gates what the professional can do later. Notifications by email in Arabic and English. Out of scope: availability, discovery and booking, payments and receipts, commission and subscriptions (slice 4b), post-session."

**Rule sources**: `brief.md` (sections 2, 4.5, 6, 7, 8, 9, 12 items 6 and 9, 12a, 13), `commission.md` (sections 6, 6b), the constitution v1.0.0, and `specs/002-accounts-sign-in/spec.md` for conventions. Where this spec and `brief.md` differ, `brief.md` wins, **except** where the owner has recorded a decision below that changes a rule; those changes must then be copied into `brief.md` by the owner (see Assumptions). Gaps still unresolved are under **Open Questions**.

## Clarifications

### Session 2026-12-13

- Q: How long does review take, given `brief.md` says one working day and the designs say two? → A: **One working day**, as in `brief.md` section 12 item 6. The designs' "two working days" wording is replaced; the difference is noted in Assumptions.
- Q: Is the licence number required at application? → A: **Optional.** The professional may enter a practice licence number. The admin checks it as part of the review. On approval the account is activated as a **verified professional** and a **verification badge** appears next to the professional's name. With no licence number, the account is still approved but shows no badge. The badge is removed if the account is later suspended or the licence is revoked.
- Q: Is "needs more information" kept as a review outcome? → A: **Yes.** It is a third outcome beside approve and reject.
- Q: How does a person apply, and when does the professional role exist? → A: The professional application is a **separate form** from client sign-up, as in the design. An existing client account **cannot convert** to a professional. The **professional role is granted only in server code, when the application is approved.**
- Q: When does an application become reviewable? → A: **Only after the applicant confirms their email.** An application whose email is never confirmed is removed, together with its documents, by the **existing 7-day cleanup from slice 002**.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Apply as a professional (Priority: P1)

A therapist who wants to offer sessions on Sakinah opens the professional application, which is a separate form from client sign-up. They enter their account details and professional details, upload their identity document and any certificates, optionally enter a practice licence number, accept the professional terms, and submit. They are told to check their email, and once the email is confirmed the application goes to review.

**Why this priority**: Without an application there is nothing to review. It is the entry point of the whole slice.

**Independent Test**: Submit a complete application in Arabic and in English. Confirm an applicant account (without the professional role) and one application exist, documents are stored privately, and the application is not reviewable until the email is confirmed.

**Acceptance Scenarios**:

1. **Given** a visitor on the professional application screen, **When** they submit a valid full name, email, Egyptian mobile number, password with matching confirmation, role, one or more specialties, years of experience, one identity document, and the terms tick, **Then** an **applicant account** and one application are created, and they see the slice 002 "check your email" screen. A licence number and certificates may be left out.
2. **Given** the application form, **When** it is shown, **Then** the role field is present with **therapist** the only selectable value. A submitted value other than therapist is refused by the server.
3. **Given** a submitted application, **When** it is stored, **Then** the account does **not** hold the professional role. The professional role is granted only when an admin approves (User Story 2). No form field, hidden field or request parameter can grant or influence any role.
4. **Given** any public screen, **When** anyone uses it by any means, **Then** it can never produce a professional or admin account. Client sign-up (slice 002) is unchanged and cannot create an application.
5. **Given** an identity document or certificate, **When** it is chosen, **Then** only JPG, PNG or PDF files up to 5 MB are accepted. A file whose real content is not one of those types is refused even if renamed. Each refusal shows its message below the field in the current language.
6. **Given** a licence number is entered, **When** it does not match the shared licence format (2 to 5 letters, optional dash, 3 to 8 digits), **Then** the field shows the shared message. If it is left empty, no message appears and the application is valid without it.
7. **Given** an email or mobile number already registered, **When** the form is submitted, **Then** the slice 002 "already registered" behaviour applies (message under the clashing field, links to sign in and reset password, resend confirmation when unconfirmed). No account or application is created.
8. **Given** a person who is signed in with a client account, **When** they open the professional application, **Then** they are told a client account cannot be turned into a professional application, and that applying needs an email address and mobile number not used by another account. No conversion is offered.
9. **Given** a signed-in applicant or professional, **When** they open the professional application form, **Then** they are sent to their own area.
10. **Given** a visitor who leaves any required field empty, **When** they submit, **Then** each missing field shows its own message and nothing is stored.
11. **Given** a document upload that fails part way, **When** the person submits, **Then** no half-created account, application or document remains: either all exist, or none do.
12. **Given** a submitted application whose email is not yet confirmed, **When** it is stored, **Then** it is marked "waiting for email confirmation", is not shown to the admin as reviewable, and the one-working-day answer time has not started.

---

### User Story 2 - The admin reviews and decides (Priority: P1)

The Sakinah admin opens the internal applications screen, sees every reviewable application, opens one, reads the details, views the identity document, the certificates and, if given, the licence number, ticks the checks, and then approves, asks for more information, or rejects. A reason is required for anything other than approval and is stored.

**Why this priority**: Professionals cannot appear to clients until this exists; it is the gate that protects clients.

**Independent Test**: Submit three applications with confirmed emails. Approve one, send one back for more information, reject one with a reason. Confirm each decision, its reason, who decided and when are stored and visible, and that only the approved person now holds the professional role.

**Acceptance Scenarios**:

1. **Given** the signed-in admin, **When** they open the applications screen, **Then** they see all reviewable applications with applicant name, specialties, years of experience, status and submitted date, and can filter by status. Applications under review are shown first, oldest first.
2. **Given** an application, **When** the admin opens it, **Then** they see the applicant's details, the role they applied for, whether a licence number was entered (and the number, if so, with the licence type the role requires), the history of earlier applications including how many times this person has been rejected before, and the identity document and any certificates.
3. **Given** the admin opens a document, **When** it displays, **Then** it is served through a short-lived link that stops working after a short time and cannot be shared as a permanent address.
4. **Given** an application under review, **When** the admin approves it, **Then** the **identity check** must be ticked. If a licence number was entered, a **licence check** is shown and its result is stored. Approval without the identity check ticked is refused with a message saying what is missing.
5. **Given** an approval, **When** it is saved, **Then**, in one step, the decision is stored, the account is granted the professional role and activated as a verified professional, and the approval time is stored. If any part fails, none of it takes effect.
6. **Given** an approval where a licence number was entered and the licence check is ticked, **When** it is saved, **Then** the verification badge is turned on for that professional. **Given** an approval with no licence number, **Then** the professional is approved and shows no badge.
7. **Given** an application under review, **When** the admin chooses "needs more information", **Then** a reason is required and stored as a message to the applicant, the status becomes "needs more information", the account keeps no professional role, and the applicant is notified.
8. **Given** an application under review, **When** the admin rejects it, **Then** a reason is required and stored, the status becomes "rejected", the account keeps no professional role, and the applicant is notified.
9. **Given** a decision, **When** it is saved, **Then** the decision, the reason, the check results, the deciding admin and the time (UTC, shown in `Africa/Cairo`) are stored and cannot be edited afterwards. A later decision on the same person is a new record.
10. **Given** an application that already has a decision, **When** the admin (or a second admin session) tries to decide the same application again, **Then** the second attempt is refused with a message that it was already decided, and the first decision stands.
11. **Given** a signed-in client, applicant or professional, **When** they try to open the applications screen or any application document by link or by typing the address, **Then** access is refused on the server and they are sent to their own area.
12. **Given** an application whose email is not yet confirmed, **When** the admin opens the applications screen, **Then** that application is not listed as reviewable and cannot be decided.

---

### User Story 3 - The applicant follows and acts on the outcome (Priority: P1)

After confirming their email, the applicant can sign in at any time and see where their application stands: under review, needs more information, rejected, or approved. If more information is needed they update the application. If it was rejected they read the reason and may apply again.

**Why this priority**: An applicant who cannot see their status or fix a problem generates support work and abandons the product.

**Independent Test**: Take one application through each outcome. At each, sign in as the applicant and confirm the screen, the stored reason, and the available action.

**Acceptance Scenarios**:

1. **Given** an application under review, **When** the applicant signs in, **Then** they see "under review", the date it was received, the answer time of **one working day**, and the email address that will be notified. They cannot change the application while it is under review (see Open Question 9).
2. **Given** an application that needs more information, **When** the applicant signs in, **Then** they see the admin's message and an action to update the application. Updating lets them change their details and replace or add documents, then resubmit. The status returns to "under review" and the earlier message stays on record.
3. **Given** a rejected application, **When** the applicant signs in, **Then** they see the reason and an action to apply again.
4. **Given** a rejected applicant who chooses to apply again, **When** they submit, **Then** a new application is created on the same account, using the application details only (the account details are not asked again), with no waiting time and no limit on the number of attempts. Earlier applications, decisions and reasons are kept and shown to the admin.
5. **Given** an approved application, **When** the applicant signs in, **Then** they see "approved" and enter the professional workspace.
6. **Given** any status screen, **When** it is viewed, **Then** it names the professional by their role (never a hard-coded "therapist" for a role that may later be psychiatrist) and uses gender-neutral wording.
7. **Given** an applicant, **When** they sign out and in again on another device, **Then** they see the same current status.
8. **Given** an applicant whose email is not yet confirmed, **When** they try to sign in, **Then** slice 002 applies: they are not let in, are told why, and are offered a resend.

---

### User Story 4 - Approval gates the professional area and sets the badge (Priority: P1)

The system uses the account's role and approval status, on the server, to decide what a person may open. Only an approved professional reaches the workspace. An applicant who is not approved sees only their application status. A verification badge marks professionals whose licence the admin has verified.

**Why this priority**: Slice 002 deliberately left "what an unapproved professional sees" to this slice, and every later professional feature depends on one reliable gate.

**Independent Test**: With one person in each of the four statuses, open the professional landing page and a stand-in for a later workspace page directly by address. Only the approved professional gets in. Then check the badge for an approved professional with a verified licence, one with no licence number, and one who is later suspended.

**Acceptance Scenarios**:

1. **Given** an applicant whose status is under review, needs more information, or rejected, **When** they open the professional area or any workspace page by link or typed address, **Then** they are shown their application status screen instead. Nothing from the workspace is shown or returned.
2. **Given** an approved professional, **When** they sign in, **Then** they land in the professional workspace as defined in slice 002.
3. **Given** a decision of approval, **When** the professional's next request arrives, **Then** the workspace is open to them without signing out.
4. **Given** later slices that add workspace pages and actions, **When** they are built, **Then** they use the one shared professional-area check; this slice provides it and a test proving it refuses every non-approved status.
5. **Given** a professional approved with a verified licence, **When** their name is shown by this or a later slice, **Then** the verification badge appears next to it.
6. **Given** a professional approved with no licence number, **When** their name is shown, **Then** no badge appears, and nothing suggests that something is missing or wrong.
7. **Given** a professional who is later suspended, or whose licence is later revoked, **When** their name is shown, **Then** the badge is no longer shown, from the next request, without any other action.
8. **Given** an applicant who is not approved, **When** their status is read, **Then** they are not counted as verified, and no badge can be shown for them.

---

### User Story 5 - Email notifications in Arabic and English (Priority: P2)

The applicant receives an email when their application is approved, needs more information, or is rejected. The admin is told when a new application is waiting. Emails are in the applicant's language and gender-neutral.

**Why this priority**: The status screen is the source of truth, so a missed email does not lose information, but the one-working-day promise only works if people are told.

**Independent Test**: Make each of the three decisions and submit an application in each language. Confirm one email per event, in the right language, with the reason where one exists.

**Acceptance Scenarios**:

1. **Given** an approval, **When** it is saved, **Then** one email goes to the applicant's account address saying the application was approved and how to sign in.
2. **Given** a "needs more information" decision, **When** it is saved, **Then** one email goes to the applicant containing the admin's message and a link to the update screen.
3. **Given** a rejection, **When** it is saved, **Then** one email goes to the applicant containing the reason and a link to apply again.
4. **Given** a new or resubmitted application with a confirmed email, **When** it becomes reviewable, **Then** one email goes to the admin address saying an application is waiting, with a link to the applications screen. The email carries no documents and no identity details.
5. **Given** an email that fails to send, **When** the decision is saved, **Then** the decision still stands, the failure is recorded, and the applicant sees the outcome on their status screen. A failed email never blocks, reverses or repeats a decision.
6. **Given** any notification, **When** it is sent, **Then** it uses the applicant's preferred language (Arabic by default), gender-neutral wording, Western digits, and shows dates and times in `Africa/Cairo`.
7. **Given** any email in this slice, **When** it is read, **Then** it never contains a password, a document, a document link, or a licence or identity number.

---

### User Story 6 - Documents stay private (Priority: P2)

Identity documents and certificates are visible only to the applicant who uploaded them and the admin reviewing them. They are never public, never in a list of public links and never reachable by guessing an address.

**Why this priority**: Identity documents are the most sensitive data the product holds (constitution principle V). This is a safety rule, though the happy path works without it being tested.

**Independent Test**: Upload a document, then try to fetch it as a visitor, as a client, as a different professional or applicant, and as the owner. Only the owner and the admin succeed, and only through a short-lived link.

**Acceptance Scenarios**:

1. **Given** an uploaded document, **When** anyone other than its owner or the admin asks for it, **Then** the server refuses, whatever address or identifier they use.
2. **Given** a document link issued to the owner or the admin, **When** it is used after its short life has passed, **Then** it no longer works and a new one must be requested through a permitted session.
3. **Given** any screen, email, log line, error message or page source, **When** inspected, **Then** no permanent document address, no identity number and no licence number appears outside the owner's own screen and the admin review screen.
4. **Given** the applicant replaces a document while the application needs more information, **When** the new file is saved, **Then** the old file remains attached to the earlier version of the application for the admin's history and is not shown as current.
5. **Given** an application whose email was never confirmed, **When** the existing 7-day cleanup from slice 002 deletes the account, **Then** the application, its decisions and every stored document file are deleted with it, with nothing left in storage.

---

### User Story 7 - Every screen in Arabic or English on any device (Priority: P2)

Every screen in this slice (application form, application status screens, admin applications list and review screen, emails) appears in Arabic by default at `/`, in English at `/en`, mirrors correctly in each direction, and works at 360, 768 and 1280 pixel widths.

**Why this priority**: Required for every screen by the constitution, but the flow can be proven before layouts are finished.

**Independent Test**: Open each screen at the three widths in both languages. No horizontal page scroll, nothing clipped, all copy from the translation files, fields labelled, targets at least 44px.

**Acceptance Scenarios**:

1. **Given** any screen in this slice, **When** viewed at 360, 768 and 1280 widths in Arabic and English, **Then** there is no horizontal page scroll and nothing is clipped or overlapping.
2. **Given** the admin applications list at 360 width, **When** it is viewed, **Then** each row becomes a stacked card with the status at the top.
3. **Given** the upload fields, **When** used by touch, keyboard or screen reader, **Then** they are labelled, operable and announce the chosen file name, its size and any error.
4. **Given** any field error, **When** shown, **Then** it appears below the field after it is left or after a submit attempt, in plain gender-neutral language naming what to fix.

---

### Edge Cases

- Two admin sessions decide the same application at the same moment: exactly one decision is stored, the other is refused (User Story 2 scenario 10).
- The professional role grant fails while the approval is being saved: neither the approval nor the role change takes effect, and the admin is told to try again.
- The applicant submits an update while the admin is deciding: updates are only possible in the "needs more information" state, so an under-review application cannot change under the reviewer.
- A file is renamed to look like a JPG but is not: refused. A PDF that is password protected or empty: refused with a message that it cannot be read.
- A file is exactly 5 MB: accepted. Slightly over: refused with the size in the message.
- The same document is uploaded twice, or two certificates share a name: both are stored as separate files; names never decide where a file is kept.
- The browser or connection drops during upload: nothing is partly saved; the form keeps the typed text and asks only for the files again.
- A rejected person applies again: it is the same account, the same email and mobile, and the new application replaces nothing; earlier applications stay as history. No "already registered" message appears because they are signed in.
- An applicant never confirms their email: the account, application and documents are deleted at 7 days by the slice 002 cleanup, and the email and mobile number become free again.
- An existing client wants to apply: no conversion; they need an email and mobile number not used by another account (User Story 1 scenario 8).
- A licence number is entered but the admin cannot verify it: see Open Question 2.
- No licence number was entered: approval is allowed, no badge is shown, no warning is shown to clients.
- The reviewer's reason contains the applicant's identity number or other private detail: it is shown only on the applicant's own screen and in the email to their own address; it is never logged.
- The admin approves while the applicant is signed in and on the status screen: on the next request they enter the workspace without signing out.
- An approved professional later has an application action: not possible; an approved account has no application action.
- A professional is later suspended or has the licence revoked: the badge disappears at once; what else they lose is decided with the suspension rules (Open Question 6).
- The email provider is down at decision time: see User Story 5 scenario 5.
- Dates are shown as "Sunday 8 November" style in the current language, in `Africa/Cairo`, with Western digits; times are stored in UTC.

## Requirements *(mandatory)*

### Functional Requirements

**Applying**

- **FR-001**: The system MUST provide a professional application, separate from client sign-up, that creates in one step an **applicant account** (no professional role) and an application waiting for email confirmation. Either all of the account, application and documents are saved, or none are.
- **FR-002**: The application MUST collect: full name, email, Egyptian mobile number, password with confirmation, role, one or more specialties, years of experience, one identity document, the acceptance of the professional terms and privacy policy, and, **optionally**, a practice licence number and certificates.
- **FR-003**: The role field MUST be present and MUST offer **therapist** only. The server MUST refuse any other value.
- **FR-004**: The professional role MUST be granted **only by server code, only at the moment an admin approves the application**, in the same step that stores the approval. No public form, field, hidden field, query value or request header MUST be able to set or change any account's role.
- **FR-004a**: Until approval, an account MUST be an applicant account: it may sign in, see its own application status, and perform its own application actions (update, apply again). It MUST NOT open the professional workspace or any other role's area. How applicant accounts fit the role list defined in slice 002 is Open Question 1.
- **FR-005**: Every rule on the form (name, email, mobile, password, licence number, file type and size, text limits) MUST come from the shared validation module with messages in both languages. This slice MUST NOT define its own rules. Digits and mobile numbers follow the slice 002 normalisation.
- **FR-006**: Email and mobile uniqueness, the "already registered" message, rate limiting of attempts and the password digit conversion MUST behave exactly as in slice 002 (FR-003a, FR-005, FR-005a).
- **FR-007**: A signed-in client MUST NOT be able to turn their account into a professional application or professional account. Client sign-up MUST NOT be able to produce an application.
- **FR-007a**: A signed-in applicant or professional who opens the professional application form MUST be redirected to their own area.
- **FR-008**: One person can have several applications over time but at most one open application (waiting for email confirmation, under review, or needs more information) at once.

**Documents**

- **FR-009**: Identity documents and certificates MUST be accepted only as JPG, PNG or PDF, at most 5 MB each, judged by the file's real content and not only its name.
- **FR-010**: Documents MUST be stored in private storage with no public address. They MUST be served only through short-lived links issued after a server-side check that the requester is the owner or the admin.
- **FR-011**: A document MUST be linked to the application version it was submitted with. Replacing a document MUST NOT delete the earlier one while that earlier application version exists.
- **FR-012**: Document names, identity numbers and licence numbers MUST NOT appear in logs, error messages, analytics or emails. Document links MUST NOT be logged.

**Review**

- **FR-013**: The internal admin area MUST include an applications list and an application review screen. Neither is linked from any public screen (slice 002 FR-032).
- **FR-014**: The review screen MUST show the applicant's details, the role applied for, the licence number if one was entered (with the licence type the role requires), the documents, the history of earlier applications and decisions with a count of earlier rejections, and these checks: **identity matches the name**, and, **only when a licence number was entered**, **licence is valid for the role**.
- **FR-015**: The admin MUST be able to decide one of: **approve**, **needs more information**, **reject**. Approve MUST require the identity check to be ticked. Needs more information and reject MUST require a reason. Whether approval with an entered licence number may proceed without the licence check ticked is Open Question 2.
- **FR-016**: A decision record MUST store the decision, the reason (where required), the check results, the deciding admin, and the time in UTC. A decision record MUST NOT be edited or deleted after it is saved.
- **FR-017**: A decision MUST be applied once. A second decision on an application that already has one MUST be refused.
- **FR-018**: Every read and write in the applications list, review screen and document access MUST be authorised in server code for the admin role. Authorisation MUST NOT rely on database row rules or on hiding a link.

**Status, gating and the badge**

- **FR-019**: A person's application status MUST be exactly one of: **waiting for email confirmation**, **under review**, **needs more information**, **rejected**, **approved**. It is derived from their latest application. Only approved leads to the professional role.
- **FR-020**: The system MUST provide one shared server-side check for the professional area. It MUST allow only an approved professional through and MUST show every applicant the application status screen instead of the workspace.
- **FR-021**: A status change MUST take effect on the person's next request without requiring sign-out.
- **FR-022**: Approval MUST, in one step with storing the decision, grant the professional role, activate the account as a verified professional and store the approval time. If any part fails, none of it takes effect.
- **FR-022a**: The **verification badge** MUST be shown next to a professional's name only when all of these hold: a licence number was entered, the admin's licence check was ticked at approval, the professional is not suspended, and the licence has not been revoked. A professional approved with no licence number MUST be approved with no badge.
- **FR-022b**: The badge MUST be worked out from the current state each time a name is shown, never copied. If the professional is later suspended or the licence is revoked, the badge MUST disappear from the next request without any other action. This slice defines these two states and the badge rule and proves it by test; the admin actions that set them are out of scope (Open Question 6).
- **FR-023**: An applicant in "needs more information" MUST be able to update details and documents and resubmit, which returns the application to "under review" and keeps the earlier decision and message on record.
- **FR-024**: A rejected applicant MUST be able to apply again with no waiting period and no limit. Each attempt is a new application on the same account.
- **FR-025**: An approved professional MUST NOT be able to submit a new application.
- **FR-026**: An application MUST become reviewable only once the applicant's email is confirmed. The one-working-day answer time starts at that moment.
- **FR-027**: An application whose email is never confirmed MUST be removed, together with its decisions and every stored document file, by the existing slice 002 daily cleanup of unconfirmed accounts (7 days after creation). This slice MUST NOT add a separate cleanup schedule.

**Notifications**

- **FR-028**: The system MUST send one email to the applicant on each of: approved, needs more information (with the stored message), rejected (with the stored reason). It MUST send one email to the admin when an application becomes reviewable or is resubmitted.
- **FR-029**: Emails MUST be in the applicant's preferred language (Arabic by default), gender-neutral, with Western digits and times in `Africa/Cairo`.
- **FR-030**: A failed email MUST NOT change, block or repeat a decision. Failures MUST be recorded and the status screen MUST remain the source of truth.
- **FR-031**: Notifications in this slice are by email only. No SMS or WhatsApp message is sent.

**Screens, language, time**

- **FR-032**: Every screen and email in this slice MUST take all copy from the translation files in Arabic and English, gender-neutral, Western digits, correct RTL and LTR, and MUST work at 360, 768 and 1280 widths with no horizontal page scroll, using only design-system tokens and components, labelled fields, keyboard operation, visible focus and touch targets of at least 44px.
- **FR-033**: Arabic is the default at `/` and English is at `/en`, as in the foundation slice.
- **FR-034**: The existing designs (`therapist-signup-web`, `therapist-pending-web`, `therapist-needs-info-web`, `therapist-rejected-web`, `therapist-approved-web`, `admin-applications-web`) are references for layout, copy and states only. Their feminine Arabic forms, "therapist"-only wording and the **"two working days"** wording MUST be replaced with neutral, role-aware wording from the Arabic copy guide and with **one working day**. Layouts at 360 and 768 widths are not in the designs and MUST be defined as the design system's gap list records.
- **FR-035**: All timestamps MUST be stored in UTC and displayed in `Africa/Cairo` by zone name. This slice stores no money and no price.

**Tests**

- **FR-036**: The rules this slice adds MUST be covered by automated tests that run without the user interface: no role granted at application, the professional role granted only on approval and in the same step as the decision, refusal of every non-therapist role value, a client unable to apply, file type and size checks, document access by owner, admin and others, short-lived link expiry, approval requiring the identity check, licence optional, badge shown only when a licence number was entered and its check ticked, badge removed on suspension or licence revocation, reason required, decision applied once, status gate for every status, immediate effect of a status change, application not reviewable before email confirmation, re-application without limit, unconfirmed-account cleanup removing application, decisions and stored files, and email failure not changing a decision. Plus end-to-end tests (Chrome project) of apply, confirm, review and decide, update after "needs more information", re-apply after rejection, and the status gate.

### Key Entities

- **Applicant account**: an account created by the professional application. It has no professional role. It can sign in, see its own status and act on its own application. Becomes a professional account only through approval. (How it fits the role list: Open Question 1.)
- **Professional application**: one submission by one account. Holds the applied-for role, specialties, years of experience, the optional licence number, the documents, the status, the submitted time, and links to its decision. A resubmission after "needs more information" is a new version of the same application. A new attempt after rejection is a new application.
- **Application document**: one file belonging to one application version, with its kind (identity or certificate), its type and size, and its private location. Never public.
- **Review decision**: one admin decision on one application: approve, needs more information, or reject, with reason, check results, the deciding admin and the time. Append-only.
- **Approval status**: derived from the latest application: waiting for email confirmation, under review, needs more information, rejected, approved.
- **Professional record state**: whether the professional is approved, suspended, and whether the licence is revoked. Read, never copied, to decide the badge and, later, access.
- **Verification badge**: not stored; derived (FR-022a, FR-022b). Marks a professional whose entered licence the admin verified.
- **Notification record**: one email sent or failed per event, so a failure is visible and nothing is sent twice.

### Out of Scope

- Availability, slots, days off and blocks; discovery, directory, public profile and booking; payments, receipts and the payment screen; commission, plans, subscriptions, statements and the billing page and its confirmation queue (slice 4b); post-session reviews, favorites and reminders.
- The professional workspace pages themselves (calendar, clients, profile editing, referral links, settings and policy text). This slice only gates them.
- The admin actions that suspend a professional or revoke a licence, and what a suspended professional can still do (Open Question 6). This slice defines only the badge rule that reacts to them.
- Adding a licence number after approval and getting it verified (Open Question 5).
- Psychiatrist registration (the role exists in the model and review checklist; registration stays closed).
- Automated licence checking or delegating review to anyone outside the Sakinah team.
- Any change to a role through a public screen.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An applicant with their documents ready can complete and submit the application in under 8 minutes on a phone, not counting email delivery.
- **SC-002**: The admin can open an application, check the documents and record a decision in under 3 minutes.
- **SC-003**: 100% of applications that are decided have a stored decision, deciding admin, time and, where required, a reason; 0 decisions exist without them.
- **SC-004**: In testing, 100% of attempts by anyone other than the owner or the admin to fetch a document are refused, and 100% of document links stop working after their short life.
- **SC-005**: In testing, 100% of applicants who are waiting for confirmation, under review, needs more information or rejected are shown the status screen and receive no workspace content; 100% of approved professionals reach the workspace.
- **SC-006**: In testing, 0 accounts hold the professional or admin role through any public screen, form field or request, and 0 accounts hold the professional role without an approval decision on record.
- **SC-007**: 100% of decided applications have one email attempt recorded, in the applicant's language; a failed email never alters the decision in any tested case.
- **SC-008**: Every screen shows no horizontal page scroll and no clipped content at 360, 768 and 1280 widths in Arabic and English.
- **SC-009**: A rejected applicant can submit a new application the same day, with no limit on attempts, in 100% of tested cases.
- **SC-010**: The "under review" screen and emails state an answer time of one working day, matching `brief.md` section 12 item 6, in both languages, and no screen says two working days.
- **SC-011**: In testing, 100% of approvals with a licence number and a ticked licence check show the badge; 0 approvals without one show it; 100% of professionals who are suspended or have the licence revoked stop showing it from the next request.
- **SC-012**: In testing, 0 applications whose email is unconfirmed are listed to the admin, and 0 of their documents remain in storage after the 7-day cleanup.

## Assumptions

- Slice 002 is complete: accounts, email confirmation, sign-in, session rules, the guard, the minimal landing pages and the daily cleanup of unconfirmed accounts exist. This slice builds on its shared validation module, phone normaliser, layout shell, translation setup, components and the Arabic copy guide.
- **Review time.** `brief.md` section 12 item 6 says one working day; the frozen designs say two working days on the sign-up and pending screens. The owner chose one working day (2026-12-13). The designs are not edited; this spec overrides their wording (FR-034).
- **Licence optional and the badge.** Owner decision 2026-12-13. This refines `brief.md` sections 4.5 and 6, which list the licence as a field checked at review without saying it may be left empty, and the design, which also treats it as optional. "Verified professional" means an approved, active professional; the **badge** additionally means a verified licence.
- **Role at approval.** Owner decision 2026-12-13. This changes how slice 002's role list is used (Open Question 1) and agrees with `brief.md` section 2 ("account yes, after internal approval").
- **`brief.md` must be updated by the owner** to record the three rule changes above, because the constitution (principle X) requires rules to change in the live rule files first. This spec does not edit `brief.md`.
- The single Sakinah admin account exists (provisioned by the owner outside any public screen). The model allows more than one admin; this slice does not limit the number.
- The application collects only the details in `brief.md` section 4.5 plus the role. Display name defaults to the full name. Bio, handle, prices, gender, session link and policy text are collected later in the workspace slice (Open Question 4).
- Rejection and "needs more information" reasons are free text written by the admin and displayed as written.
- The badge is shown wherever a professional's name is shown by this or a later slice; in this slice that is the professional's own workspace landing page and the admin review screen. Public display belongs to the directory and profile slices.
- The stack is the one already recorded in `brief.md` section 15 and the constitution (private storage for documents, Resend for email). **No new dependency is expected.** If planning finds one is needed, it is listed for the owner's approval before it is added.
- The professional terms and privacy pages are placeholders until privacy and retention are decided (`brief.md` section 12 item 9), as in slice 002.
- The admin's notification address comes from configuration, not from the database or from any public input.

## Open Questions

Decided items are in **Clarifications** and are not repeated. The earlier questions 1 to 5 (review time, licence optional, needs-more-information, how a professional applies, email confirmation) are closed; the numbering below is new. Each question gives a recommended answer and the reason. Until the owner decides, the spec assumes the recommendation.

**Blocks planning** means the plan cannot be written safely without an answer, because the answer changes the data model or a rule that is costly to reverse. The other questions have a safe default and can be answered during or after planning.

| # | Topic | Blocks planning? |
|---|-------|------------------|
| 1 | How an applicant account fits the role list | **Yes** |
| 2 | Licence number entered but the admin does not verify it | **Yes** |
| 3 | Specialties: fixed list or free text | **Yes** |
| 4 | What "completes a professional profile" includes | **Yes** |
| 5 | Adding a licence number after approval | No |
| 6 | Suspending a professional or revoking a licence | No |
| 7 | Retention of identity documents and certificates | No |
| 8 | Field limits not given in the brief | No |
| 9 | Edits and time limit while waiting | No |
| 10 | Which emails are sent | No |
| 11 | Language of the admin's reason | No |
| 12 | One admin or several | No |
| 13 | Acceptance of professional and commission terms | No |
| 14 | The approved screen and the plan explanation | No |

**Q1. How does an applicant account fit the role list? (BLOCKS planning)**
Slice 002 says every account has exactly one of three roles (client, professional, admin) and its sign-in, guard and landing code use only those. Your decision says the professional role is granted only at approval, and a pending applicant must still be able to sign in and see their status. An applicant is therefore neither a client nor yet a professional.
*Recommended:* add a fourth account state, **applicant**, with exactly one role at a time still true. An applicant lands on the application status screen and can open nothing else; approval changes applicant to professional in the same step as the decision. This amends slice 002 (the role list, the landing function and the guard), so the owner must approve the amendment.
*Reason:* it keeps "exactly one role", keeps the rule that the professional role is granted only at approval, and cannot open any area by accident. The alternative, giving applicants the client role until approval, would let them use client features and blurs the "a client cannot become a professional" rule.

**Q2. What if a licence number was entered but the admin does not verify it? (BLOCKS planning)**
Your decision covers "no number, approved, no badge" and "number verified, badge". It does not say whether an admin may approve someone whose entered number could not be verified.
*Recommended:* the admin cannot approve while the licence check is unticked when a number was entered. They use "needs more information" (to ask for a better document) or reject. They can still approve if the number is removed by the applicant through an update. *Reason:* it removes a third state ("approved with a number nobody verified"), so the badge always means a checked licence and the tests stay simple. If you prefer to allow approval without the badge, the badge rule (FR-022a) already supports it; only FR-015 changes.

**Q3. Are specialties a fixed list or free text? (BLOCKS planning)**
The design shows chips plus "+ new specialty".
*Recommended:* a fixed list owned by Sakinah, each with an Arabic and an English name, and no applicant-created specialties. A request for a new one is handled by the owner adding it to the list. *Reason:* the directory filter built later needs consistent values in both languages, and free text would produce duplicates and untranslated entries. This shapes the data model, so it is needed before planning.

**Q4. What does "completes a professional profile" include? (BLOCKS planning)**
The brief puts bio, handle (`@handle`), the two prices, gender and policy text in the profile and settings of the workspace slice, not in the application.
*Recommended:* this slice collects only the brief's flow 4.5 details (the form above). Bio, handle, prices, gender and policies are entered in the workspace slice, after approval. *Reason:* none of them affects the approval decision, a shorter form loses fewer applicants, and prices and policy belong with the booking rules they feed. If you want any of them at application time, they must be added to FR-002 and the data model before planning.

**Q5. Can a professional add a licence number after approval and get the badge?**
The design says a licence can be added later from the professional profile. No flow for verifying it later exists.
*Recommended:* not in this slice. The badge stays off until a later slice adds "submit a licence for verification" with its own admin step. *Reason:* it needs its own review screen and rules, and the no-badge state is already safe and silent.

**Q6. Who suspends a professional or revokes a licence, and what do they lose?**
Your decision removes the badge in both cases but nothing in the rules says how those states are set, or what a suspended professional can still open. This touches Constitution IV: a confirmed client session is never cancelled for a professional's status.
*Recommended:* this slice only defines the two states and the badge rule (FR-022b). The admin actions and the effect on the workspace are decided in a later slice, together with Constitution IV and billing. Until then the owner changes the state by hand in the database. *Reason:* the effects on confirmed sessions and clients interact with slices 2 to 4b and should not be guessed here.

**Q7. How long are identity documents and certificates kept?**
`brief.md` section 12 item 9 (privacy and retention) is open and needs a lawyer.
*Recommended:* no automatic deletion in this slice other than the 7-day removal for unconfirmed applications. Documents stay while the account exists and are deleted with it; the owner records the final rule in the brief after legal advice. *Reason:* deleting evidence of a decision cannot be undone, while keeping it for now can be changed later, and the documents are private and reachable only by short links.

**Q8. What are the field limits not given in the brief?**
Missing: range for years of experience, number of specialties, number of certificates, length of a reason.
*Recommended:* years of experience a whole number from 0 to 60; 1 to 5 specialties; exactly 1 identity document; up to 5 certificates; a reason 10 to 500 characters. All set once in the shared validation module with messages in both languages. *Reason:* `brief.md` section 8 requires a minimum and maximum on every text field and gives none for these; these are ordinary and easy to change in one place.

**Q9. Can an applicant change or withdraw an application that is under review? Is there a time limit on "needs more information"?**
The brief is silent on both.
*Recommended:* no changes and no withdrawal while under review; changes allowed only in "needs more information"; no time limit on answering in the MVP. *Reason:* the reviewer must read a fixed set of documents; a time limit would add closing rules nobody has decided, and a slow applicant costs nothing.

**Q10. Which emails are sent?**
`brief.md` section 9 lists only approved, needs more information and rejected for the applicant, and nothing for the admin.
*Recommended:* send exactly those three, plus one email to the admin when an application becomes reviewable. No separate "application received" email (slice 002's confirmation email and the status screen cover it). *Reason:* with one admin and a one-working-day promise, the admin must be told or the promise fails; extra applicant emails are not in the brief.

**Q11. In which language does the admin write a reason?**
The reason is free text and goes into the applicant's email and status screen unchanged.
*Recommended:* the review screen shows the applicant's preferred language and the admin writes the reason in it; the reason is displayed exactly as written. *Reason:* it matches the brief's rule that authored content is shown as written, and avoids a translation feature.

**Q12. One admin or several?**
This request says "the single Sakinah admin"; `brief.md` says "internal team" and slice 002 allows several admins.
*Recommended:* build for one or more admins with no assignment or locking, record which admin decided, and rely on the "already decided" check (FR-017). *Reason:* the same code serves one admin today and a team later at no extra cost.

**Q13. Where are the professional terms and the commission terms accepted?**
The design has one tick for the professional terms and a statement that the data is true. `commission.md` section 9 item 7 says an accepted-terms timestamp is recorded at approval and re-confirmed when rates change.
*Recommended:* this slice stores the applicant's acceptance of the professional terms and privacy policy, and its time, at submission. Acceptance of commission terms and the default plan belong to slice 4b. *Reason:* commission is out of scope here and its wording is not final.

**Q14. Does the approved screen explain the pricing plans?**
`commission.md` section 6 says the approval screen explains both plans.
*Recommended:* in this slice the approved screen confirms approval and opens the workspace; slice 4b adds the plan text. *Reason:* the plan text states prices and rates, which are billing rules owned by 4b, and approval must not wait on them.
