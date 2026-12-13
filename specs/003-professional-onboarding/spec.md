# Feature Specification: Professional Onboarding and Approval

**Feature Branch**: `003-professional-onboarding`

**Created**: 2026-12-13

**Status**: Draft

**Input**: User description: "Slice 003: professional onboarding and approval. A user with the professional role applies and completes a professional profile. They submit required details and documents for review; documents are stored privately. The single Sakinah admin reviews each application and approves or rejects it, with a reason stored. Approval status gates what the professional can do later. Notifications by email in Arabic and English. Out of scope: availability, discovery and booking, payments and receipts, commission and subscriptions (slice 4b), post-session."

**Rule sources**: `brief.md` (sections 2, 4.5, 6, 7, 8, 9, 12 items 6 and 9, 12a, 13), `commission.md` (sections 6, 6b), the constitution v1.0.0, and `specs/002-accounts-sign-in/spec.md` for conventions. Where this spec and `brief.md` differ, `brief.md` wins and this spec is corrected. Conflicts and gaps found in the rule files are not settled here; they are listed under **Open Questions**, each with a recommended answer.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Apply as a professional (Priority: P1)

A therapist who wants to offer sessions on Sakinah opens the professional application, enters their account details and professional details, uploads their identity document and any certificates, accepts the professional terms, and submits. They are told the application is received and when to expect an answer.

**Why this priority**: Without an application there is nothing to review. It is the entry point of the whole slice.

**Independent Test**: Submit a complete application in Arabic and in English. Confirm the application exists with status "under review", the account has the professional role, and the documents are stored privately.

**Acceptance Scenarios**:

1. **Given** a visitor on the professional application screen, **When** they submit a valid full name, email, Egyptian mobile number, password with matching confirmation, role, one or more specialties, years of experience, licence number, one identity document, and the terms tick, **Then** a professional account and one application with status "under review" are created, and they see a "check your email" screen as in slice 002.
2. **Given** the application form, **When** it is shown, **Then** the role field is present with **therapist** the only selectable value. A submitted value other than therapist is refused by the server.
3. **Given** a submitted application, **When** it is stored, **Then** the professional role on the account was set by server code from the fact that this application action ran. No form field, hidden field or request parameter can set, change or influence it.
4. **Given** any public screen other than the professional application, **When** anyone uses it by any means, **Then** it can never produce a professional or admin account (slice 002 rule, unchanged).
5. **Given** an identity document or certificate, **When** it is chosen, **Then** only JPG, PNG or PDF files up to 5 MB are accepted. A file whose real content is not one of those types is refused even if renamed. Each refusal shows its message below the field in the current language.
6. **Given** a licence number, **When** it does not match the shared licence format (2 to 5 letters, optional dash, 3 to 8 digits), **Then** the field shows the shared message.
7. **Given** an email or mobile number already registered, **When** the form is submitted, **Then** the slice 002 "already registered" behaviour applies (message under the clashing field, links to sign in and reset password, resend confirmation when unconfirmed). No account or application is created.
8. **Given** a person who is already signed in as a client, **When** they open the professional application, **Then** they are not offered a way to turn the account into a professional account (see Open Question 4).
9. **Given** a visitor who leaves any required field empty, **When** they submit, **Then** each missing field shows its own message and nothing is stored.
10. **Given** a document upload that fails part way, **When** the person submits, **Then** no half-created application remains: either the account, application and all documents exist, or none do.

---

### User Story 2 - The admin reviews and decides (Priority: P1)

The Sakinah admin opens the internal applications screen, sees every application, opens one, reads the details and views the identity and licence documents, ticks the identity and licence checks, and then approves, asks for more information, or rejects. A reason is required for anything other than approval and is stored.

**Why this priority**: Professionals cannot appear to clients until this exists; it is the gate that protects clients.

**Independent Test**: Submit three applications. Approve one, send one back for more information, reject one with a reason. Confirm each decision, its reason, who decided and when are stored and visible on the application.

**Acceptance Scenarios**:

1. **Given** the signed-in admin, **When** they open the applications screen, **Then** they see all applications with applicant name, specialties, years of experience, status and submitted date, and can filter by status. Applications under review are shown first, oldest first.
2. **Given** an application, **When** the admin opens it, **Then** they see the applicant's details, their role and the licence type that role requires, the previous application history including how many times this person has been rejected before, and the identity document and any certificates.
3. **Given** the admin opens a document, **When** it displays, **Then** it is served through a short-lived link that stops working after a short time and cannot be shared as a permanent address.
4. **Given** an application under review, **When** the admin approves it, **Then** both the identity check and the licence check must be ticked. Approval without both ticks is refused with a message saying what is missing.
5. **Given** an application under review, **When** the admin chooses "needs more information", **Then** a reason is required and stored as a message to the applicant, the status becomes "needs more information", and the applicant is notified.
6. **Given** an application under review, **When** the admin rejects it, **Then** a reason is required and stored, the status becomes "rejected", and the applicant is notified.
7. **Given** a decision, **When** it is saved, **Then** the decision, the reason, the identity and licence check results, the deciding admin and the time (UTC, shown in `Africa/Cairo`) are stored and cannot be edited afterwards. A later decision on the same person is a new record.
8. **Given** an application that already has a decision, **When** the admin (or a second admin session) tries to decide the same application again, **Then** the second attempt is refused with a message that it was already decided, and the first decision stands.
9. **Given** a signed-in client or professional, **When** they try to open the applications screen or any application document by link or by typing the address, **Then** access is refused on the server and they are sent to their own area.
10. **Given** an applicant whose email is not yet confirmed, **When** the admin opens the applications screen, **Then** that application is not listed as reviewable (see Open Question 5).

---

### User Story 3 - The applicant follows and acts on the outcome (Priority: P1)

After applying, the professional can sign in at any time and see where their application stands: under review, needs more information, rejected, or approved. If more information is needed they update the application. If it was rejected they read the reason and may apply again.

**Why this priority**: An applicant who cannot see their status or fix a problem generates support work and abandons the product.

**Independent Test**: Take one application through each outcome. At each, sign in as the applicant and confirm the screen, the stored reason, and the available action.

**Acceptance Scenarios**:

1. **Given** an application under review, **When** the applicant signs in, **Then** they see "under review", the date it was received, the expected answer time, and the email address that will be notified. They cannot change the application while it is under review (see Open Question 9).
2. **Given** an application that needs more information, **When** the applicant signs in, **Then** they see the admin's message and an action to update the application. Updating lets them change their details and replace or add documents, then resubmit. The status returns to "under review" and the earlier message stays on record.
3. **Given** a rejected application, **When** the applicant signs in, **Then** they see the reason and an action to apply again.
4. **Given** a rejected applicant who chooses to apply again, **When** they submit, **Then** a new application is created on the same account, with no waiting time and no limit on the number of attempts. Earlier applications, decisions and reasons are kept and shown to the admin.
5. **Given** an approved application, **When** the applicant signs in, **Then** they see "approved" and enter the professional workspace.
6. **Given** any status screen, **When** it is viewed, **Then** it uses the role to name the professional (never a hard-coded "therapist" for a role that may later be psychiatrist) and uses gender-neutral wording.
7. **Given** a professional who has not been approved, **When** they sign out and in again on another device, **Then** they see the same current status.

---

### User Story 4 - Approval status gates the professional area (Priority: P1)

The system knows each professional's approval status and uses it, on the server, to decide what they may open. Only an approved professional reaches the workspace. Later slices rely on this one rule.

**Why this priority**: Slice 002 deliberately left "what an unapproved professional sees" to this slice, and every later professional feature depends on a single, reliable gate.

**Independent Test**: With one professional in each of the four statuses, open the workspace landing page and a stand-in for a later workspace page directly by address. Only the approved professional gets in.

**Acceptance Scenarios**:

1. **Given** a professional whose status is under review, needs more information, or rejected, **When** they open the professional area or any workspace page by link or typed address, **Then** they are shown their application status screen instead. Nothing from the workspace is shown or returned.
2. **Given** an approved professional, **When** they sign in, **Then** they land in the professional workspace as defined in slice 002.
3. **Given** the status changes (for example approved after being under review), **When** the professional's next request arrives, **Then** the new status applies immediately, without signing out.
4. **Given** later slices that add workspace pages and actions, **When** they are built, **Then** they use the one shared approval check; this slice provides it and a test proving it refuses every non-approved status.
5. **Given** a professional who is not approved, **When** their application status is read, **Then** they are not counted as verified, and the "verified" marker is set only by an approval.
6. **Given** an approval, **When** it is saved, **Then** the professional's verified marker is turned on and the approval time is stored. Showing professionals in a directory is out of scope; the marker is what that later slice will read.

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

**Independent Test**: Upload a document, then try to fetch it as a visitor, as a client, as a different professional, and as the owner. Only the owner and the admin succeed, and only through a short-lived link.

**Acceptance Scenarios**:

1. **Given** an uploaded document, **When** anyone other than its owner or the admin asks for it, **Then** the server refuses, whatever address or identifier they use.
2. **Given** a document link issued to the owner or the admin, **When** it is used after its short life has passed, **Then** it no longer works and a new one must be requested through a permitted session.
3. **Given** any screen, email, log line, error message or page source, **When** inspected, **Then** no permanent document address, no identity number and no licence number appears outside the owner's own screen and the admin review screen.
4. **Given** the applicant replaces a document while the application needs more information, **When** the new file is saved, **Then** the old file remains attached to the earlier version of the application for the admin's history and is not shown as current.
5. **Given** an account deleted automatically because the email was never confirmed (slice 002), **When** that happens, **Then** its application and documents are deleted with it.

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

- Two admin sessions decide the same application at the same moment: exactly one decision is stored, the other is refused (US2 scenario 8).
- The applicant submits an update while the admin is deciding: updates are only possible in the "needs more information" state, so an under-review application cannot change under the reviewer.
- A file is renamed to look like a JPG but is not: refused. A PDF that is password protected or empty: refused with a message that it cannot be read.
- A file is exactly 5 MB: accepted. Slightly over: refused with the size in the message.
- The same document is uploaded twice, or two certificates share a name: both are stored as separate files; names never decide where a file is kept.
- The browser or connection drops during upload: nothing is partly saved; the form keeps the typed text and asks only for the files again.
- A rejected person applies again with the same email and mobile: it is the same account; no "already registered" message appears because they are signed in.
- An unconfirmed applicant never confirms: the account, application and documents are deleted at 7 days (slice 002 rule).
- The reviewer's reason contains the applicant's identity number or other private detail: it is shown only on the applicant's own screen and in the email to their own address; it is never logged.
- The admin approves while the professional is signed in and on the status screen: on the next request they see the approval without signing out.
- The professional's email has not been confirmed but they have a valid status: slice 002 still blocks sign-in until it is confirmed.
- An approved professional later applies again by any route: not possible; an approved account has no application action.
- The email provider is down at decision time: see US5 scenario 5.
- Dates are shown as "Sunday 8 November" style in the current language, in `Africa/Cairo`, with Western digits; times are stored in UTC.

## Requirements *(mandatory)*

### Functional Requirements

**Applying**

- **FR-001**: The system MUST provide a professional application that creates, in one step, a professional account and an application with status "under review". Either all of the account, application and documents are saved, or none are.
- **FR-002**: The application MUST collect: full name, email, Egyptian mobile number, password with confirmation, role, one or more specialties, years of experience, licence number, one identity document, optional certificates, and the acceptance of the professional terms and privacy policy.
- **FR-003**: The role field MUST be present and MUST offer **therapist** only. The server MUST refuse any other value.
- **FR-004**: The professional role MUST be granted only by server code, as a consequence of the application action itself. No public form, field, hidden field, query value or request header MUST be able to set or change any account's role.
- **FR-005**: Every rule on the form (name, email, mobile, password, licence number, file type and size, text limits) MUST come from the shared validation module with messages in both languages. This slice MUST NOT define its own rules. Digits and mobile numbers follow the slice 002 normalisation.
- **FR-006**: Email and mobile uniqueness, the "already registered" message, rate limiting of attempts and the password digit conversion MUST behave exactly as in slice 002 (FR-003a, FR-005, FR-005a).
- **FR-007**: A signed-in client MUST NOT be able to convert their account to a professional account. An account has exactly one role (slice 002 FR-027).
- **FR-008**: The application MUST be bound to the account that submitted it. One person can have several applications over time but at most one open application (under review or needs more information) at once.

**Documents**

- **FR-009**: Identity documents and certificates MUST be accepted only as JPG, PNG or PDF, at most 5 MB each, judged by the file's real content and not only its name.
- **FR-010**: Documents MUST be stored in private storage with no public address. They MUST be served only through short-lived links issued after a server-side check that the requester is the owner or the admin.
- **FR-011**: A document MUST be linked to the application version it was submitted with. Replacing a document MUST NOT delete the earlier one while that earlier application version exists.
- **FR-012**: Document names, identity numbers and licence numbers MUST NOT appear in logs, error messages, analytics or emails. Document links MUST NOT be logged.

**Review**

- **FR-013**: The internal admin area MUST include an applications list and an application review screen. Neither is linked from any public screen (slice 002 FR-032).
- **FR-014**: The review screen MUST show the applicant's details, the licence type required by the applicant's role, the documents, the history of earlier applications and decisions with a count of earlier rejections, and two checks: **identity matches the name** and **licence is valid for the role**.
- **FR-015**: The admin MUST be able to decide one of: **approve**, **needs more information**, **reject**. Approve MUST require both checks to be ticked. Needs more information and reject MUST require a reason.
- **FR-016**: A decision record MUST store the decision, the reason (where required), both check results, the deciding admin, and the time in UTC. A decision record MUST NOT be edited or deleted after it is saved.
- **FR-017**: A decision MUST be applied once. A second decision on an application that already has one MUST be refused.
- **FR-018**: Every read and write in the applications list, review screen and document access MUST be authorised in server code for the admin role. Authorisation MUST NOT rely on database row rules or on hiding a link.

**Status and gating**

- **FR-019**: A professional's approval status MUST be exactly one of: **under review**, **needs more information**, **rejected**, **approved**. It is derived from their latest application.
- **FR-020**: The system MUST provide one shared server-side approval check for the professional area. It MUST allow only the approved status through and MUST show every other status the application status screen instead of the workspace.
- **FR-021**: A status change MUST take effect on the professional's next request without requiring sign-out.
- **FR-022**: Approval MUST set the professional's verified marker and store the approval time. No other action sets it.
- **FR-023**: A professional in "needs more information" MUST be able to update details and documents and resubmit, which returns the application to "under review" and keeps the earlier decision and message on record.
- **FR-024**: A rejected professional MUST be able to apply again with no waiting period and no limit. Each attempt is a new application on the same account.
- **FR-025**: An approved professional MUST NOT be able to submit a new application.
- **FR-026**: An application MUST become reviewable only once the applicant's email is confirmed. Its review-time promise starts then.
- **FR-027**: Deleting an unconfirmed account under the slice 002 seven-day rule MUST delete its application, decisions and documents.

**Notifications**

- **FR-028**: The system MUST send one email to the applicant on each of: approved, needs more information (with the stored message), rejected (with the stored reason). It MUST send one email to the admin when an application becomes reviewable or is resubmitted.
- **FR-029**: Emails MUST be in the applicant's preferred language (Arabic by default), gender-neutral, with Western digits and times in `Africa/Cairo`.
- **FR-030**: A failed email MUST NOT change, block or repeat a decision. Failures MUST be recorded and the status screen MUST remain the source of truth.
- **FR-031**: Notifications in this slice are by email only. No SMS or WhatsApp message is sent.

**Screens, language, time**

- **FR-032**: Every screen and email in this slice MUST take all copy from the translation files in Arabic and English, gender-neutral, Western digits, correct RTL and LTR, and MUST work at 360, 768 and 1280 widths with no horizontal page scroll, using only design-system tokens and components, labelled fields, keyboard operation, visible focus and touch targets of at least 44px.
- **FR-033**: Arabic is the default at `/` and English is at `/en`, as in the foundation slice.
- **FR-034**: The existing designs (`therapist-signup-web`, `therapist-pending-web`, `therapist-needs-info-web`, `therapist-rejected-web`, `therapist-approved-web`, `admin-applications-web`) are references for layout, copy and states only. Their feminine Arabic forms and "therapist"-only wording MUST be replaced with neutral, role-aware wording from the Arabic copy guide. Layouts at 360 and 768 widths are not in the designs and MUST be defined as the design system's gap list records.
- **FR-035**: All timestamps MUST be stored in UTC and displayed in `Africa/Cairo` by zone name. This slice stores no money and no price.

**Tests**

- **FR-036**: The rules this slice adds MUST be covered by automated tests that run without the user interface: role set only by the application action, refusal of every non-therapist role value, file type and size checks, document access by owner, admin and others, short-lived link expiry, approval requiring both checks, reason required, decision applied once, status gate for all four statuses, immediate effect of a status change, re-application without limit, unconfirmed-account deletion removing documents, and email failure not changing a decision. Plus end-to-end tests (Chrome project) of apply, review and decide, update after "needs more information", re-apply after rejection, and the status gate.

### Key Entities

- **Professional application**: one submission by one professional account. Holds the submitted details (specialties, years of experience, licence number, role), the documents, the status, the submitted time, and links to its decision. A resubmission after "needs more information" is a new version of the same application. A new attempt after rejection is a new application.
- **Application document**: one file belonging to one application version, with its kind (identity or certificate), its type and size, and its private location. Never public.
- **Review decision**: one admin decision on one application: approve, needs more information, or reject, with reason, the two check results, the deciding admin and the time. Append-only.
- **Approval status**: the professional's current standing, derived from the latest application: under review, needs more information, rejected, approved.
- **Verified marker**: set on approval, read by later slices. Not shown publicly in this slice.
- **Notification record**: one email sent or failed per event, so a failure is visible and nothing is sent twice.

### Out of Scope

- Availability, slots, days off and blocks; discovery, directory, public profile and booking; payments, receipts and the payment screen; commission, plans, subscriptions, statements and the billing page and its confirmation queue (slice 4b); post-session reviews, favorites and reminders.
- The professional workspace pages themselves (calendar, clients, profile editing, referral links, settings and policy text). This slice only gates them.
- Revoking or suspending an approved professional (Open Question 11).
- Psychiatrist registration (the role exists in the model and review checklist; registration stays closed).
- Automated licence checking or delegating review to anyone outside the Sakinah team.
- Any change to a role through a public screen.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An applicant with their documents ready can complete and submit the application in under 8 minutes on a phone, not counting email delivery.
- **SC-002**: The admin can open an application, check both documents and record a decision in under 3 minutes.
- **SC-003**: 100% of applications that are decided have a stored decision, deciding admin, time and, where required, a reason; 0 decisions exist without them.
- **SC-004**: In testing, 100% of attempts by anyone other than the owner or the admin to fetch a document are refused, and 100% of document links stop working after their short life.
- **SC-005**: In testing, 100% of requests from professionals who are under review, need more information or are rejected are shown the status screen and receive no workspace content; 100% of approved professionals reach the workspace.
- **SC-006**: In testing, 0 accounts gain the professional or admin role through any public screen, form field or request, other than through the application action itself.
- **SC-007**: 100% of decided applications have one email attempt recorded, in the applicant's language; a failed email never alters the decision in any tested case.
- **SC-008**: Every screen shows no horizontal page scroll and no clipped content at 360, 768 and 1280 widths in Arabic and English.
- **SC-009**: A rejected applicant can submit a new application the same day, with no limit on attempts, in 100% of tested cases.
- **SC-010**: The "under review" screen states the same answer time as `brief.md` section 12 item 6 in both languages.

## Assumptions

- Slice 002 is complete: accounts, email confirmation, sign-in, session rules, the three roles, the guard and the minimal landing pages exist. This slice builds on its shared validation module, phone normaliser, layout shell, translation setup, components and the Arabic copy guide.
- The single Sakinah admin account exists (provisioned by the owner outside any public screen). The model allows more than one admin; this slice does not limit the number.
- The review promise shown to applicants follows `brief.md` section 12 item 6 (one working day), pending Open Question 1.
- The application collects only the details in `brief.md` section 4.5 plus the role. Display name defaults to the full name. Bio, handle, prices, gender, session link and policy text are collected later in the workspace slice (Open Question 14).
- Rejection and "needs more information" reasons are free text written by the admin and displayed as written.
- The stack is the one already recorded in `brief.md` section 15 and the constitution (private storage for documents, Resend for email). **No new dependency is expected.** If planning finds one is needed, it is listed for the owner's approval before it is added.
- The professional terms and privacy pages are placeholders until privacy and retention are decided (`brief.md` section 12 item 9), as in slice 002.
- The admin's notification address comes from configuration, not from the database or from any public input.

## Open Questions

Each question gives a recommended answer and the reason. None are settled in this spec; the recommendation is what this spec assumes until the owner decides. Questions 1 to 5 contradict or leave a gap in the rule files and should be answered first.

**Q1. How long does review take? `brief.md` and the designs disagree.**
`brief.md` section 12 item 6 says the target is **one working day**, shown on the "under review" screen. The designs say "two working days" (sign-up and pending screens).
*Recommended:* one working day. *Reason:* the brief is the live rule and the owner decided it; the designs are frozen older snapshots. A promise shorter than the real turnaround is a risk, so the owner should confirm the one admin can keep it.

**Q2. Is the licence number required?**
The design says it is optional and an applicant without one appears without the "licensed" badge. `brief.md` section 6 says the licence is checked at review and section 4.5 lists it as a field. The review checklist in the design ties approval to the licence being valid.
*Recommended:* required, and approval needs the licence check ticked. *Reason:* the whole purpose of approval is protecting clients; an approved therapist with no verified licence defeats it. Nothing in the brief defines an unlicensed approved professional, so inventing that state would be a new product rule.

**Q3. Is "needs more information" in scope?**
This slice's request says approve or reject. `brief.md` sections 4.5 and 9 and three designs include a third outcome, "needs more information".
*Recommended:* include it. *Reason:* the brief decided it, the screen and email are already designed, and without it every unclear document photo becomes a rejection, which the brief says is the usual case (bad licence scan). Removing it later is cheaper than adding it.

**Q4. How does a professional apply when public sign-up makes clients only, and an account has one role?**
`brief.md` section 2 says a professional account exists "after internal approval", but section 4.5 and the designs have the person sign up first and be approved after. Slice 002 says professional accounts are created by this slice. A person who already has a client account cannot reuse their email or mobile number.
*Recommended:* a separate professional application form that creates the account and the application together, with the role set by that server action alone. An existing client cannot convert; they would need a different email and mobile number, or ask the owner for help. Approval gates the workspace, not sign-in. *Reason:* it keeps the rule that no public field sets a role, keeps one role per account (slice 002), and avoids building a role-conversion flow nobody has asked for. The cost is a rare awkward case for someone who is both client and professional.

**Q5. Does the application wait for email confirmation?**
Slice 002 blocks sign-in until the email is confirmed and deletes unconfirmed accounts after 7 days. The application form submits documents at the same moment as the account is created.
*Recommended:* the application is stored immediately but becomes reviewable, and the admin is notified, only once the email is confirmed. If never confirmed, the account, application and documents are deleted at 7 days. *Reason:* the applicant is told the outcome by email, so an unconfirmed address means a decision nobody can receive; it also stops fake applications from filling the admin's queue.

**Q6. How long are identity documents and certificates kept?**
`brief.md` section 12 item 9 (privacy and retention, including documents) is open and needs a lawyer.
*Recommended:* no automatic deletion in this slice. Documents stay while the account exists and are deleted with the account; the owner records the final retention rule in the brief after legal advice. *Reason:* deleting evidence of a decision is irreversible, while keeping it for now can be changed later. Because documents are private and short-link only, keeping them does not raise exposure.

**Q7. Are specialties a fixed list or free text?**
The design shows chips plus "+ new specialty".
*Recommended:* a fixed list owned by Sakinah, each with an Arabic and an English name, and no applicant-created specialties. An "other" request is handled by the owner adding to the list. *Reason:* the directory filter built later needs consistent values in both languages; free text would produce duplicates and untranslated entries.

**Q8. What are the field limits not given in the brief?**
Missing: range for years of experience, number of specialties, number of certificates, length of a reason.
*Recommended:* years of experience a whole number from 0 to 60; 1 to 5 specialties; exactly 1 identity document; up to 5 certificates; a reason 10 to 500 characters. All set once in the shared validation module with messages in both languages. *Reason:* `brief.md` section 8 requires a minimum and maximum on every text field and gives none for these; these values are ordinary and easy to change in one place.

**Q9. Can an applicant change or withdraw an application that is under review? Is there a time limit on "needs more information"?**
The brief is silent on both.
*Recommended:* no changes and no withdrawal while under review; changes allowed only in "needs more information"; no time limit on answering in the MVP. *Reason:* the reviewer must be reading a fixed document set; a limit would add automated closing rules nobody has decided, and a slow applicant costs nothing.

**Q10. Which emails are sent?**
`brief.md` section 9 lists only approved, needs more information, rejected for the applicant, and nothing for the admin.
*Recommended:* send exactly those three, plus one email to the admin when an application becomes reviewable. No separate "application received" email (slice 002's confirmation email and the status screen already cover it). *Reason:* with one admin and a one-working-day promise, the admin must be told or the promise fails; extra applicant emails are not in the brief.

**Q11. Can an approved professional be suspended or have approval withdrawn?**
Not in the brief. A professional whose licence lapses is a client-safety matter.
*Recommended:* not in this slice. The gate (FR-020, FR-021) already makes a status change take effect on the next request, so a later admin tool can add it without rework; until then the owner changes it by hand. *Reason:* the rules for it (what happens to confirmed sessions, what the professional is told) interact with Constitution IV and slice 4b and should be decided with them, not guessed here.

**Q12. In which language does the admin write a reason?**
The admin's reason is free text and goes into the applicant's email and status screen unchanged.
*Recommended:* the review screen shows the applicant's preferred language and the admin writes the reason in it; the reason is displayed exactly as written. *Reason:* it matches the brief's rule that authored content is shown as written, and avoids a translation feature. A gentle language marker on the reason can be added later.

**Q13. One admin or several?**
This request says "the single Sakinah admin"; `brief.md` says "internal team" and slice 002 allows several admins.
*Recommended:* build for one or more admins with no assignment or locking, record which admin decided, and rely on the "already decided" check. *Reason:* the same code serves one admin today and a team later, at no extra cost.

**Q14. Does "completes a professional profile" include bio, handle, prices and gender?**
The brief puts bio, handle, prices, gender and policy text in the profile and settings of the workspace slice, not in the application.
*Recommended:* the application collects only what the brief's flow 4.5 lists; the rest is entered in the workspace slice after approval. *Reason:* none of it affects the approval decision, a shorter form loses fewer applicants, and prices and policy belong with the booking rules they feed.

**Q15. Do the professional terms and the commission terms get accepted here?**
The design has one tick for the professional terms and a statement that the data is true. `commission.md` section 9 item 7 says an accepted-terms timestamp is recorded on the professional's record at approval and re-confirmed when rates change.
*Recommended:* this slice stores the applicant's acceptance of the professional terms and privacy policy and its time at submission. Acceptance of commission terms, the plan explanation shown on approval, and the default pay-as-you-go plan belong to slice 4b. *Reason:* commission is out of scope here, and its wording is not final.

**Q16. Is there an "approved" screen with the plan explanation from `commission.md`?**
`commission.md` section 6 says the approval screen explains both plans.
*Recommended:* in this slice the approved screen confirms approval and links into the workspace; slice 4b adds the plan text. *Reason:* the plan text states prices and rates, which are billing rules owned by 4b, and approval must not wait on them.
