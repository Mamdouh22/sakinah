# Feature Specification: Accounts and Sign-In

**Feature Branch**: `002-accounts-sign-in`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: "Slice: Accounts and sign-in. People can create an account, sign in, recover access, and be recognised by role. Sign up requires an email AND an Egyptian mobile number, plus a password. Sign in with mobile + password, or email + password. Email confirmation after sign up. Password reset through the email on the account, including when the user signed in with their mobile number. No SMS or WhatsApp codes anywhere in the MVP. Three roles: client, professional, Sakinah admin team; the role decides which area a user lands in after sign in. Use the existing phone normaliser and validation module from the foundation slice. Screens in Arabic (default) and English, responsive at 360/768/1280, using the existing design system and components. Out of scope: professional onboarding and approval, availability, booking, payments, billing."

**Rule sources**: `brief.md` (section 7 "Accounts and security", section 8 validation, section 12 item 13) and the constitution. Where this spec and `brief.md` differ, `brief.md` wins and this spec is corrected.

## Clarifications

### Session 2026-12-10

- Q: When sign-up uses an email or mobile number that already belongs to an account, what does the person see? → A: Plainly, the field that clashes shows "already registered" under it (both fields if both clash, whether one account or two), with links to sign in and reset password, plus resend confirmation when that account's email is unconfirmed. No account is created and no email is sent. This is the one place the product reveals that an account exists.
- Q: How many failed sign-ins before a pause, how long, and what does the person see? → A: 5 failures for the same identifier within 15 minutes pause that identifier for 15 minutes; a separate limit of 20 failures in 15 minutes pauses an origin. During a pause even a correct password is refused. The message is identical for known and unknown identifiers and links to password reset. The counter clears on a successful sign-in or completed password reset.
- Q: How long does a signed-in session last, and is there a "stay signed in" option? → A: Sign-in has a "Stay signed in" tick box, unticked by default (shown to all, because the role is unknown before sign-in). Unticked: the session ends when the browser closes or after 12 hours without activity. Ticked: up to 30 days. For admin team accounts the tick box is ignored and the session ends after 8 hours without activity. Sign-out and password reset end sessions.
- Q: Are the five defaults (sign-in blocked until email confirmed; clients-only public sign-up; 24h confirmation and 1h reset links; no account enumeration on sign-in and reset; placeholder terms page) decided? → A: Yes, all five are confirmed as decided product rules.
- Q: Should a password typed with Arabic-Indic or Eastern Arabic-Indic digits work the same as with Western digits? → A: Yes. Those digits are converted to Western digits when the password is set, confirmed and checked at sign-in, and the digit rule counts the converted digits (FR-003a).
- Q: Does a signed-in visitor get redirected away from the confirmation and reset link pages? → A: No. Only sign-in, sign-up and forgot-password redirect a signed-in visitor; the two link pages work for anyone (FR-030a).
- Q: What does the link-no-longer-valid page offer? → A: A field asking for the email address (or, for reset, email or mobile number) so a new link can be sent, with the same answer for any input.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Create a client account (Priority: P1)

A visitor who wants a Sakinah account opens the sign-up screen, enters their full name, email, Egyptian mobile number and a password, accepts the terms and privacy policy, and submits. They are told to check their email, and receive a confirmation message in the language they were using.

**Why this priority**: Nothing else in this slice, or in any later slice that needs a signed-in person, works without an account. It is the entry point for every client.

**Independent Test**: Complete the sign-up form with valid details in Arabic and in English. Confirm a confirmation email arrives, and that opening its link marks the account confirmed.

**Acceptance Scenarios**:

1. **Given** a visitor on the sign-up screen, **When** they submit a valid name, email, Egyptian mobile number, password, matching password confirmation and the terms tick, **Then** an account is created with the client role and they see a "check your email" screen naming the address they used.
2. **Given** a visitor who typed the mobile number in any accepted form (for example `01012345678`, `+201012345678`, or Arabic-Indic digits), **When** they submit, **Then** the same account is created and the number is treated as one number in every form.
3. **Given** a visitor who leaves the email or the mobile number empty, **When** they submit, **Then** sign-up is refused and each missing field shows its own message below it. Email alone or mobile alone is never enough.
4. **Given** a visitor who enters an email already linked to an account, **When** they submit, **Then** no account is created, no email is sent, and the email field shows "This email is already registered" in the current language, with links to **Sign in** and **Reset password**.
   - The same applies to a mobile number already linked to an account: the mobile field shows "This mobile number is already registered" with the same two links.
   - If both the email and the mobile number are already registered, whether to one account or to two different accounts, both fields show their own message.
   - If the existing account's email is still unconfirmed, the message also offers **Resend confirmation email**, sent to that account's email only.
5. **Given** a visitor who enters a password with fewer than 8 characters, or without both letters and digits, **When** they leave the field or submit, **Then** the shared validation message appears in the current language.
6. **Given** a new account, **When** the visitor opens the link in the confirmation email, **Then** the account is marked as email-confirmed and they are taken to sign in.
7. **Given** a confirmation link that has expired or was already used, **When** it is opened, **Then** the visitor sees a clear message and a field asking for their email address, so a new confirmation email can be sent. The answer is the same for any address.

---

### User Story 2 - Sign in with mobile or email and land in the right area (Priority: P1)

A returning person enters either their mobile number or their email address, plus their password. After signing in they arrive in the area that matches their role: clients in the client area, professionals in the professional workspace, and the Sakinah admin team in the internal admin area.

**Why this priority**: Signing in and being recognised by role is the slice's stated goal, and every later slice depends on knowing who is signed in and what they may see.

**Independent Test**: Create one account of each role. Sign in to each with its email and again with its mobile number. Each arrives in its own area and cannot open another role's area.

**Acceptance Scenarios**:

1. **Given** a confirmed client account, **When** the client signs in with their email and password, **Then** they land in the client area.
2. **Given** the same account, **When** the client signs in with their mobile number (in any accepted form) and password, **Then** they land in the same place as with the email.
3. **Given** a confirmed professional account, **When** they sign in, **Then** they land in the professional workspace.
4. **Given** a Sakinah admin team account, **When** they sign in, **Then** they land in the internal admin area, which is not linked from any public screen.
5. **Given** a signed-in user, **When** they try to open an area that belongs to a different role (by link or by typing the address), **Then** access is refused and they are sent to their own area. The check happens on the server, not only by hiding links.
6. **Given** a visitor who is not signed in, **When** they try to open any role area, **Then** they are sent to the sign-in screen.
7. **Given** a wrong password, an unknown email or an unknown mobile number, **When** the person submits, **Then** they see the same neutral message ("details don't match") in every case, so the screen does not reveal whether an account exists.
8. **Given** an account whose email is not yet confirmed, **When** its owner signs in with the correct password, **Then** they are not let in; they are told the email needs confirming and can request a new confirmation email.
8a. **Given** the sign-in screen, **When** it is shown, **Then** it has a "Stay signed in" tick box, unticked, labelled in the current language and operable by keyboard and touch. For admin team accounts the tick box has no effect and the session ends after 8 hours without activity.
9. **Given** a signed-in user, **When** they choose sign out, **Then** their session ends on that device and any role area is closed to them until they sign in again.
10. **Given** 5 failed sign-in attempts for the same identifier (email or normalised mobile number) within 15 minutes, **When** the 5th fails, **Then** further attempts for that identifier are paused for 15 minutes. The screen says "Too many attempts. Try again in 15 minutes, or reset your password." in the current language, with a link to reset password. A correct password during the pause is refused with the same message.
11. **Given** an identifier that has no account, **When** it fails 5 times within 15 minutes, **Then** it is paused and shown the identical message, so the pause does not reveal whether an account exists.
12. **Given** a paused identifier, **When** the owner completes a password reset or the 15 minutes pass, **Then** the failure count clears and sign-in works again. A successful sign-in before the limit also clears the count.
13. **Given** one origin that has failed 20 sign-in attempts within 15 minutes across any identifiers, **When** the 20th fails, **Then** that origin is paused for 15 minutes with the same message.

---

### User Story 3 - Recover access with a password reset by email (Priority: P1)

A person who forgot their password enters their email or their mobile number on the "forgot password" screen. Whichever they used, a reset link is sent to the email address on the account. They open the link, choose a new password, and are signed in or sent to sign in.

**Why this priority**: There are no SMS or WhatsApp codes, so email is the only way back in. Without reset, a forgotten password means a lost account.

**Independent Test**: Request a reset using the email, then again using the mobile number, for the same account. Both send one link to the account email; either link sets a new password and the old password stops working.

**Acceptance Scenarios**:

1. **Given** a visitor on the forgot-password screen, **When** they enter the email of an account, **Then** a reset link is sent to that email and the screen says one was sent if the account exists.
2. **Given** a visitor who enters the mobile number of an account (in any accepted form), **When** they submit, **Then** the reset link is sent to the email on that account, not to the mobile number, and the screen shows the same message as for an email.
3. **Given** an email or mobile number with no account, **When** it is submitted, **Then** the screen shows the same message as for a known account and nothing is sent, so the screen does not reveal who has an account.
4. **Given** a valid reset link, **When** it is opened, **Then** the person can enter a new password and a matching confirmation that follow the shared password rule.
5. **Given** a new password saved through a reset link, **When** the reset completes, **Then** the old password no longer works, the link cannot be used again, and any other signed-in sessions of that account are ended.
6. **Given** a reset link that has expired (valid for one hour), was already used, or was replaced by a newer request, **When** it is opened, **Then** the person sees a clear message and a field asking for their email or mobile number, so a new link can be sent. The answer is the same for any input.
7. **Given** a person whose email was never confirmed, **When** they complete a password reset through the link in that email, **Then** the account is also treated as email-confirmed, because the link proves they control the address.
8. **Given** a successful password reset, **When** it completes, **Then** a notice is emailed to the account address saying the password was changed.

---

### User Story 4 - Use every screen in Arabic or English on any device (Priority: P2)

Every screen in this slice (sign-up, "check your email", confirmation result, sign-in, forgot password, reset password, and the landing screen for each role) appears in Arabic by default, mirrors correctly in English, and works at phone, tablet and desktop widths. Emails sent by this slice are in the language the person was using.

**Why this priority**: Bilingual and responsive are non-negotiable rules for every screen, but the account flows can be proven working before every layout is polished.

**Independent Test**: Open each screen at 360, 768 and 1280 widths in Arabic and English. No horizontal page scroll, no clipped content, all copy from the translation files, all fields labelled, all targets at least 44px.

**Acceptance Scenarios**:

1. **Given** a first-time visitor, **When** they open sign-in or sign-up, **Then** it is in Arabic, right to left, and the language switcher is available.
2. **Given** any screen in this slice, **When** it is viewed at 360, 768 and 1280 widths in either language, **Then** no horizontal page scroll appears and nothing is clipped or overlapping.
3. **Given** a field error, **When** it is shown, **Then** it appears below the field after the field is left or after a submit attempt, in plain gender-neutral wording in the current language.
4. **Given** a person who switched language before signing up, **When** the confirmation and reset emails are sent, **Then** they are written in that language and are gender-neutral.
5. **Given** the three screens that mix mobile and email in one field (sign-in, forgot password), **When** a person types, **Then** the field accepts either an email or an Egyptian mobile number and tells them clearly which it expects if the entry is neither.

---

### User Story 5 - Keep the three roles apart (Priority: P2)

The system knows each account's role (client, professional, or Sakinah admin team) and uses it for where they land and what they may open. Public sign-up only ever creates clients. Professional and admin roles are never self-assigned.

**Why this priority**: Wrong role assignment is a privacy and security failure (constitution, principle V), but this slice only needs the foundation of it; professional approval is the next slice.

**Independent Test**: Try to create a professional or admin account through the public sign-up screen by any means. It is impossible; only the client role results.

**Acceptance Scenarios**:

1. **Given** the public sign-up screen, **When** anyone completes it, **Then** the account created is a client, whatever else is submitted along with the form.
2. **Given** a client account, **When** its owner tries to change their own role, **Then** there is no way to do so.
3. **Given** an account, **When** its role is read, **Then** exactly one of the three roles is returned.
4. **Given** the professional role, **When** a professional account exists but has not yet been approved, **Then** the sign-in landing is still the professional area; what that area shows for an unapproved account is defined in the next slice.

---

### Edge Cases

- The mobile number is Egyptian but typed with spaces, dashes, a `+20` or `0020` prefix, or Arabic-Indic digits: it is accepted and normalised to one form. A number that is not an Egyptian mobile number is refused with the shared message.
- Two people try to sign up with the same email or the same mobile number at the same moment: only one account results.
- An email differs only in letter case or surrounding spaces: it is treated as the same email.
- A person asks for a confirmation or reset email repeatedly: sending is rate limited, and only the newest link works.
- The email provider fails to deliver: the person still sees the "check your email" screen, can resend, and no sign-in is allowed until the email is confirmed.
- A person is already signed in and opens the sign-in, sign-up or forgot-password screen: they are sent to their own area. The confirmation and reset link pages are not redirected (FR-030a).
- A person's session is open on two devices and the password is reset: both sessions end.
- Someone opens a confirmation or reset link while signed in as a different account: the link acts on the account it was issued for and does not change the signed-in account.
- A browser autofills the mobile number into the email field, or the reverse: the combined sign-in field decides by what was typed, not by which field was used.
- Passwords are never shown in messages, emails, logs or error screens, and the screen never says which part (identifier or password) was wrong.

## Requirements *(mandatory)*

### Functional Requirements

**Sign up**

- **FR-001**: The system MUST let a visitor create an account with full name, email, Egyptian mobile number, password, password confirmation, and a tick accepting the terms of use and privacy policy.
- **FR-002**: Sign-up MUST require both an email and an Egyptian mobile number. An account MUST NOT be created with only one of them.
- **FR-003**: Every rule on the sign-up form (name, email, mobile, password, matching confirmation) MUST come from the existing shared validation module, with its messages in both languages. This slice MUST NOT define its own rules.
- **FR-003a**: Arabic-Indic (٠-٩) and Eastern Arabic-Indic (۰-۹) digits in a password MUST be converted to Western digits (0-9) when the password is set (sign-up, reset), compared with its confirmation, and checked at sign-in, so the same password works from any keyboard. The "at least one digit" rule counts the converted digits. Nothing else in the password is changed (no trimming, no case change).
- **FR-004**: Every Egyptian mobile number MUST pass through the existing phone normaliser before it is checked, stored, compared or looked up, so that any accepted written form maps to one number.
- **FR-005**: An email address MUST be unique across accounts, ignoring letter case and surrounding spaces. A mobile number MUST be unique across accounts after normalisation.
- **FR-005a**: When sign-up hits an email or mobile number that is already registered, the system MUST say so plainly under the clashing field(s), offer sign in and reset password, and offer resend confirmation when that account's email is unconfirmed. It MUST NOT create an account or send any email. Sign-up attempts MUST be rate limited so this message cannot be used to list accounts in bulk. Sign-up is the only screen allowed to reveal that an account exists.
- **FR-006**: Public sign-up MUST create client accounts only.
- **FR-007**: A newly created account MUST have an unconfirmed email until its owner confirms it.
- **FR-007a**: An account whose email has not been confirmed is deleted automatically 7 days after it was created, by a daily scheduled job. This frees the email and mobile number, so no one can hold another person's details by signing up and never confirming. A confirmed account is never affected.

**Email confirmation**

- **FR-008**: After sign-up the system MUST send a confirmation email to the address given, containing a single-use link, in the language the visitor was using.
- **FR-009**: The person MUST be able to ask for the confirmation email to be sent again, with a limit on how often.
- **FR-010**: A confirmation link MUST work once, expire after 24 hours, and be replaced by any newer one.
- **FR-011**: A person whose email is unconfirmed MUST NOT be able to sign in. They MUST be told why and offered a resend.
- **FR-012**: The mobile number is a login identifier and contact detail only. It is never verified, and no SMS or WhatsApp message or code is sent or required anywhere in this slice.

**Sign in and sign out**

- **FR-013**: The system MUST let a person sign in with either their email and password or their mobile number and password, through one sign-in field that accepts either.
- **FR-014**: When the identifier is a mobile number, the system MUST find the account through the normalised number and then check the password for that account, so that mobile sign-in and email sign-in reach the same account.
- **FR-015**: On any failed sign-in (unknown identifier, wrong password) the system MUST show one neutral message that does not reveal whether the account exists or which part was wrong.
- **FR-016**: The system MUST pause sign-in attempts for an identifier for 15 minutes after 5 failures within 15 minutes, and for an origin for 15 minutes after 20 failures within 15 minutes. A correct password during a pause MUST NOT bypass it. The pause MUST apply identically to identifiers with no account. The failure count MUST clear on a successful sign-in or completed password reset. The message MUST be the same in every case and link to password reset.
- **FR-017**: A signed-in person MUST be able to sign out, ending that session.
- **FR-018**: Sign-in MUST offer a "Stay signed in" tick box, unticked by default, on the sign-in screen. Unticked, the session MUST end when the browser closes or after 12 hours without activity. Ticked, it MUST last up to 30 days. For admin team accounts the tick box MUST be ignored (the screen cannot know the role before sign-in) and their session MUST end after 8 hours without activity. A session MUST also end on sign-out or password reset. When a session has expired, the person MUST be sent to sign in and then back to the area they were opening.
- **FR-019**: The account record MUST NOT assume a password is the only credential. Adding another sign-in method (Google, Facebook) later is out of this slice, but nothing here may block it.

**Password reset**

- **FR-020**: The forgot-password screen MUST accept an email or an Egyptian mobile number.
- **FR-021**: A reset link MUST always be sent to the email on the account, whichever identifier the person typed. It MUST NOT be sent to the mobile number.
- **FR-022**: The screen MUST show the same confirmation message whether or not an account matches, and MUST NOT reveal the email on the account.
- **FR-023**: A reset link MUST work once, expire after one hour, and be replaced by any newer one. Requests MUST be rate limited.
- **FR-024**: The new password MUST follow the shared password rule and be entered twice.
- **FR-025**: After a successful reset the system MUST end all other sessions of the account and email the account address a notice that the password changed.
- **FR-026**: Completing a reset through the emailed link MUST also confirm the account's email.

**Roles and landing**

- **FR-027**: Every account MUST have exactly one role from: client, professional, Sakinah admin team. *(Amended by slice 003, 2026-12-13: two more statuses, **applicant** and **rejected**, exist for people who applied to become a professional. Both land on `/application` and are refused in every other area.)*
- **FR-028**: After sign-in the system MUST send a client to the client area, a professional to the professional workspace, and an admin team member to the internal admin area.
- **FR-029**: Access to each area MUST be enforced on the server for every request. Hiding a link is not enough. A signed-in person opening another role's area MUST be refused and redirected to their own.
- **FR-030**: A visitor who is not signed in MUST be redirected to sign-in when opening a role area.
- **FR-030a**: A signed-in visitor who opens sign-in, sign-up or forgot-password MUST be redirected to their own area. The confirmation-link page and the reset-link page MUST work for anyone, including a person signed in as someone else, and MUST NOT change the signed-in account.
- **FR-031**: The role MUST NOT be changeable by the account's owner or through any public screen or submitted form field.
- **FR-032**: The internal admin area MUST NOT be linked from any public screen.
- **FR-033**: This slice MUST provide a landing screen for each of the three areas inside the existing layout shell, with just enough content to prove the person is recognised (for example their name and area name, and a sign-out control). The real content of each area belongs to later slices.

**Screens, language and accessibility**

- **FR-034**: Every screen and email in this slice MUST take all copy from the translation files in Arabic and English, with gender-neutral wording, Western digits, and correct right-to-left and left-to-right layouts.
- **FR-035**: Every screen MUST work at 360, 768 and 1280 widths in both directions with no horizontal page scroll, using only the design system's tokens and components, with labelled fields, keyboard operation, visible focus and touch targets of at least 44px.
- **FR-036**: Errors MUST appear below the field after it is left or after a submit attempt, and MUST name what to fix.
- **FR-037**: The existing designs (`client-auth`, `forgot-password`, `reset-password`) are references for layout, copy and states only; their feminine Arabic forms MUST be replaced with the neutral wording from the Arabic copy guide.
- **FR-038**: Passwords, link tokens and the URLs that carry them MUST never appear in logs, error messages, analytics or screens. Confirmation and reset emails MUST NOT contain the password.

**Tests**

- **FR-039**: Rules that this slice adds (uniqueness, mobile-to-account lookup, role landing, role access refusal, link expiry and single use, neutral failure messages, attempt limits) MUST be covered by automated tests that run without the user interface, plus end-to-end tests of the sign-up, sign-in, reset and role-landing flows.

### Key Entities

- **Account**: one person's sign-in record. Holds the full name, one email (unique, case-insensitive), one normalised Egyptian mobile number (unique), the email-confirmed state, the preferred language, the terms acceptance date, exactly one role, and its credentials. It is structured so more than one kind of credential could be attached later.
- **Role**: one of client, professional, Sakinah admin team. Decides the landing area and which areas the account may open.
- **Confirmation link**: a single-use, 24-hour link tied to one account's email, replaced by any newer one.
- **Reset link**: a single-use, one-hour link tied to one account, replaced by any newer one.
- **Session**: a signed-in period on one device, ended by sign-out, expiry or a password reset.
- **Sign-in attempt record**: a count of recent failures per identifier and origin, used only to pause attempts.

### Out of Scope

- Professional sign-up, document upload, internal review and approval (next slice). Professional and admin accounts are provisioned outside this slice's public screens.
- Client profile and settings pages, change password while signed in, delete account, favorites, history (later account work).
- Return-to-booking after sign-in, and guest booking with the optional "create an account" tick (booking slices).
- Sign in with Google or Facebook; any SMS or WhatsApp code or message.
- Availability, booking, payments, receipts, billing and commission.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new visitor can create an account and finish email confirmation in under 3 minutes, not counting email delivery time.
- **SC-002**: A returning person can sign in in under 20 seconds on a phone, using either their email or their mobile number.
- **SC-003**: A person who forgot their password can reach the "new password saved" screen in under 4 minutes, not counting email delivery time, whether they started from email or mobile.
- **SC-004**: In testing, 100% of signed-in users of each role land in their own area, and 100% of attempts to open another role's area are refused.
- **SC-005**: 100% of sign-up attempts with a missing email or missing mobile number are refused, and 0 accounts exist without both.
- **SC-006**: Signing in with a mobile number in any of its accepted written forms reaches the same account every time, in 100% of tested forms.
- **SC-007**: Failed sign-in and reset requests for unknown and known identifiers are indistinguishable to the person (same message, same screen) in 100% of tested cases.
- **SC-008**: Every screen in this slice shows no horizontal page scroll and no clipped content at 360, 768 and 1280 widths in both Arabic and English.
- **SC-009**: Confirmation and reset emails arrive within 2 minutes in normal conditions, in the language the person was using.
- **SC-010**: No SMS or WhatsApp message is sent or requested anywhere in the product.

## Assumptions

- **Decided (owner, 2026-12-10)**: Public sign-up creates clients only. Professional accounts are created by the next slice's onboarding, and Sakinah admin team accounts are provisioned internally by the owner, never through a public screen.
- **Decided (owner, 2026-12-10)**: Sign-in requires a confirmed email. The person is told why and can resend the confirmation email. Completing a password reset also confirms the email.
- **Decided (owner, 2026-12-10)**: A confirmation link lasts 24 hours and a reset link 1 hour. Both are single-use and replaced by any newer link.
- **Decided (owner, 2026-12-10)**: Sign-in and password reset never reveal whether an account exists; the one exception is the sign-up "already registered" message (FR-005a).
- **Decided (owner, 2026-12-10)**: Accounts whose email was never confirmed are deleted 7 days after creation by a daily scheduled job (FR-007a, `brief.md` section 7).
- **Decided (owner, 2026-12-10)**: The terms of use and privacy policy are linked from sign-up. Their final wording is an open item in the brief (privacy and retention), so the link points to a placeholder page until that is decided.
- The sign-in failure limit is decided (5 per identifier, 20 per origin, 15-minute pause). Resend and sign-up limits use sensible fixed values set during planning, and none are configurable by users.
- Full name uses the shared name rule (at least 3 characters, letters only, at least two words).
- The preferred language is taken from the language the visitor is using at sign-up, and is what emails use; changing it later belongs to account settings.
- Session lengths are decided (see FR-018); how activity is measured is set during planning.
- The landing screens for the three areas are minimal placeholders inside the existing layout shell; the shell's navigation for client, professional and admin is only as complete as the foundation slice made it.
- This slice depends on the foundation slice's shared validation module, phone normaliser, layout shell, translation setup and components, and on the Arabic copy guide for neutral wording.
- Where this spec describes behaviour, it is the owner's product rule; how it is built (hosting, email provider, authentication service) is decided in `/speckit.plan` within the stack already recorded in `brief.md` section 15.
