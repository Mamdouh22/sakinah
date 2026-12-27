# Feature Specification: Discovery and Booking

**Feature Branch**: `master` (existing branch; no branch hook configured)

**Created**: 2026-12-26

**Status**: Clarified — Q1–Q9 answered on 2026-12-27; production prerequisites and draft copy remain

**Input**: Slice 005: discover professionals and book online sessions from open availability, reuse slice 004 visibility, hold slots and define confirmation/payment boundaries, cover B-02 races, Cairo DST, integer piastres, bilingual draft copy and protected confirmed sessions. No plan, tasks, code or real database access.

**Authority**: `brief.md`, `commission.md`, `.specify/memory/constitution.md` and the owner's instructions. The brief wins over frozen design references. Here 005/006 means repository slice numbering, not the older suggested sequence in brief section 13.

## Clarifications

### Session 2026-12-27

- Q: Q1 — Public details and missing content? → A: Licence numbers are private and never shown to clients. Hide missing biography/career sections entirely, without placeholders. With no reviews, show a small neutral line (DRAFT, e.g. "No reviews yet"). Reuse only slice 003's badge rule, with no "unverified" label, explanation or tooltip. Claim session languages only when supplied by the professional.
- Q: Q2 — Directory controls and ordering? → A: Search by name or specialty; filter by role, specialty and professional gender, with all selected filters matching. Sort alphabetically by name in the interface language. Defer favorites-only until favorites exists; no price/rating ranking.
- Q: Q3 — Professional settings? → A: 005 consumes prices, policy, hold duration and short-notice settings, using synthetic fixtures for development/tests. Real professional settings screens are a prerequisite before production booking; profile/settings editing is outside 005.
- Q: Q4 — Short-notice boundaries and deadlines? → A: More than 14 elapsed hours is standard; 2 through 14 hours inclusive is short notice with professional opt-in only; below 2 hours is not bookable. At creation, show the upload cutoff as the earlier of configured hold expiry and one hour before the session. After upload, review is due within 60 minutes and always before session start; escalate at 30 minutes after upload. Record this rule in brief section 7 in its own commit.
- Q: Q5 — Optional guest account creation? → A: Reserve as a guest first. Optional existing sign-up requires email confirmation and returns to the reservation; attach only after verified email ownership. Booking does not depend on completing sign-up. Matching contact details alone neither attach a booking nor reveal an account exists.
- Q: Q6 — Narrow-screen layout? → A: Single-column reservation form with summary ABOVE it and a compact seven-day client strip, built from existing responsive shell components. Frozen design folders remain unchanged.
- Q: Q7 — Privacy and retention? → A: Require a separate personal-data-processing consent checkbox, distinct from cancellation/refund policy acceptance. Consent text, retention periods and deletion rules are DRAFT / owner-to-supply and must be supplied and approved before production release. Invent no periods, legal promises or final wording. Professional/legal review is a follow-up. Booking notes remain private to the owning professional.
- Q: Q8 — Booking-created emails? → A: 005 shows reference and deadline on screen only. Decide and deliver client/professional booking-created emails together with 006 notifications before the combined journey goes live. Guests need the emailed reference to find their booking later.
- Q: Q9 — Mid-form price/policy edits? → A: Show the new terms and require fresh explicit acceptance before any hold. Existing bookings retain their snapshots.

- Q: F08 — What does refusal navigation cover in 005? → A: Owner approved 2026-12-27: date/count feedback plus existing bookings-area navigation is the 005 boundary. Navigation to a specific affected booking is deferred to slice 006; no booking-management screen is added.
- Q: T006 — Professional gender values? → A: Owner approved 2026-12-27: optional `male` / `female`; empty means not stated. DRAFT Arabic labels «ذكر» / «أنثى» pending copy review; no client gender.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Find a professional and a session (Priority: P1)

Visitors browse the directory, search by name or specialty, filter by specialty, professional role and optionally professional gender, open a public profile and choose an available online session. An account is not required.

**Why this priority**: Clients need accurate information and genuinely bookable times.

**Independent Test**: Browse test professionals and availability in Arabic and English, filter results and select a slot without signing in.

**Acceptance Scenarios**:

1. **Given** public professional information, **When** a visitor browses/searches/filters, **Then** matching profiles show actual public information and prices, never demo ratings, fabricated career history or private application documents. Results match all selected filters and sort alphabetically by name in the interface language; no favorites-only control or price/rating ranking appears in 005.
2. **Given** authoritative professional data obtained on the server, **When** client-facing availability is requested, **Then** `canShowAvailabilityToClients` under the slice 004 contract decides visibility; a false result exposes no slots, including through direct links or altered requests. Its condition is not copied into this slice.
3. **Given** open, held, confirmed and blocked slots, weekly days off and whole-/part-day closures, **When** the picker opens, **Then** only open, future, uncovered slots satisfying visibility and notice rules are selectable. Private closure reasons are never exposed.
4. **Given** a session more than 14 elapsed hours away, **When** selected, **Then** standard booking applies; from 2 up to and including 14 hours, short-notice booking applies only with professional opt-in; below 2 hours the session is not bookable. The short-notice upload cutoff is the earlier of configured hold expiry and one hour before the session.
5. **Given** no matching professionals or selectable slots, **When** results open, **Then** the page explains the empty result in the active language and allows changing filters/date without inventing availability.
6. **Given** unstated professional gender, **When** no gender filter is selected, **Then** the profile remains eligible; a stated-gender filter does not match it. Client gender is never collected.

7. **Given** missing biography/career and no reviews, **When** a profile opens, **Then** missing sections are hidden without placeholders and a small neutral no-reviews line is shown (DRAFT). Licence numbers are never shown; session-language claims require supplied data.
8. **Given** either result of slice 003's badge rule, **When** a profile opens, **Then** qualifying professionals have the existing badge, others have no "unverified" label, and there is no badge explanation/tooltip.

### User Story 2 - Reserve as a guest or signed-in client (Priority: P1)

Clients choose session type, supply contact details and optional notes, accept the cancellation/refund policy and separately consent to personal-data processing, and submit. Success holds the selected slot and shows the reference and actual payment deadline. It does not confirm payment.

**Why this priority**: A valid held reservation is the outcome of slice 005.

**Independent Test**: Submit against a test slot as a guest and signed-in client; inspect the booking, held slot, snapshots and handoff summary without payment services.

**Acceptance Scenarios**:

1. **Given** valid selection, complete booking settings, policy acceptance and separate personal-data-processing consent, **When** the client submits valid details, **Then** exactly one `awaiting` booking and its slot's `held` state are saved together. The summary shows professional, type, actual duration, Cairo time/date, price, reference and actual deadline.
2. **Given** missing/invalid name, mobile, email, policy acceptance or separate personal-data-processing consent, or notes over 500 characters, **When** submitted, **Then** no booking/hold is created and shared bilingual validation explains what to fix. Existing name/mobile/email rules are reused.
3. **Given** a selection followed by sign-in, **When** sign-in succeeds, **Then** the client returns to that selection with their own details prefilled and eligibility rechecked. Selection alone does not reserve it. A stale selection is explained; no replacement slot is silently chosen.
4. **Given** a standard session 20 elapsed hours away and a 24-hour professional hold setting, **When** booked, **Then** the hold lasts 8 elapsed hours, ending 12 hours before the session. A shorter professional setting shortens it further.
5. **Given** two clients concurrently submitting for the same open slot, **When** both requests complete, **Then** at most one active booking owns the slot and the loser receives an unavailable-slot outcome. Repeating the successful submission creates neither another booking nor a longer hold.
6. **Given** an existing booking, **When** the professional later edits price or policy, **Then** its accepted snapshots remain unchanged. If price or policy changes between display and submission, show the new terms and require fresh explicit acceptance before any hold.
7. **Given** forged price, professional status, client identifier or slot state, **When** submitted, **Then** authoritative server data and authorisation prevent altered prices, access to another client's booking or bypassing eligibility.

8. **Given** an opt-in session 4 hours away with a 24-hour hold setting, **When** reserved, **Then** the displayed upload cutoff is 3 hours after creation; with a 1-hour setting it is 1 hour after creation. At exactly 2 hours away, the cutoff is 1 hour after creation; exactly 14 hours is also short notice. Without opt-in, no session from 2 through 14 hours is bookable.
9. **Given** a timely short-notice upload, **When** 006 handles review, **Then** a decision is due within 60 minutes and always before the session starts, with escalation at 30 minutes after upload if still pending. Reaching the upload cutoff during review does not blindly release the slot.
10. **Given** a guest chooses account creation, **When** the reservation succeeds, **Then** it remains guest-owned through the existing sign-up/email-confirmation flow and returns to the reservation; only verified email ownership permits attachment. Abandoned/unconfirmed sign-up leaves the booking valid, and matching contact details alone neither attach it nor reveal an account exists.
11. **Given** either the policy or separate data-processing consent checkbox is missing, **When** submitted, **Then** no booking or hold is created. Checking one never counts as checking the other. Test wording is DRAFT; owner-approved consent, retention and deletion rules are required before production release.
12. **Given** a successful 005 reservation, **When** its handoff opens, **Then** reference and deadline are visible on screen without promising an email from 005. Before the combined journey goes live, 006 must deliver the client/professional booking-created emails, including the guest's reference for later lookup.
13. **Given** required professional settings are unavailable, **When** reservation is attempted, **Then** no production-ready booking is offered or invented price/policy used. Development and tests use synthetic fixtures; production booking waits for real professional settings screens.

### User Story 3 - Keep bookings safe during availability edits (Priority: P1)

A reservation must remain trustworthy when availability changes at the same time.

**Why this priority**: This closes the specification gap identified by slice 004 B-02 and enforces Constitution IV.

**Independent Test**: Coordinate test-only booking and availability operations so their checks and writes interleave in both orders; inspect all resulting records.

**Acceptance Scenarios**:

1. **Given** an open slot, **When** a weekly-day-off update reads no protected booking, a booking attempts to hold the slot before that update writes, and both finish, **Then** either the day off succeeds and booking is refused, or booking succeeds and the day off is refused. They MUST NOT both succeed with a booking on the new day off. Repeat with booking's eligibility read before the day-off write.
2. **Given** that same race window, **When** a whole-day or part-day closure overlaps any part of the selected session, **Then** the same mutually exclusive outcome holds in both interleavings. Neither operation may return success promising an incompatible result. Adjacent non-overlapping ranges remain allowed under existing rules.
3. **Given** a held or confirmed slot, **When** a professional deletes/blocks it or adds an overlapping closure/weekly day off, **Then** the change is refused, with date/count feedback where returned and existing bookings-area navigation; the booking and slot remain intact. Navigation to the specific affected booking is deferred to slice 006; 005 adds no booking-management screen.
4. **Given** a confirmed session, **When** professional billing becomes blocked or availability changes, **Then** confirmation, scheduled time, client entitlement and authorised access to the joining link remain intact. These events never cancel, block or overwrite the session.

### User Story 4 - Book across languages and clock changes (Priority: P1)

Session times and deadlines must mean the same thing in Arabic, English and across Egypt's daylight-saving changes.

**Why this priority**: A one-hour error can cause missed sessions or payment deadlines.

**Independent Test**: With a controlled clock, book valid daytime sessions after each Cairo DST transition from before it; inspect UTC instants and both language displays.

**Acceptance Scenarios**:

1. **Given** a new visitor at `/`, **When** discovery/booking opens, **Then** Arabic is the default with RTL; `/en` supplies English with LTR. Switching language preserves the selection and meaning of price/deadline. Every new string remains DRAFT until owner approval.
2. **Given** a booking made before the last-Friday-of-April clock change for a valid daytime session after it, whose hold spans the transition, **When** viewed before/after the change, **Then** stored UTC session/expiry instants are unchanged, displays resolve IANA `Africa/Cairo`, and countdowns use elapsed time without one-hour drift. With a session 20 elapsed hours away and a 24-hour setting, the hold still lasts 8 elapsed hours across the transition.
3. **Given** the equivalent booking spanning the end-of-last-Thursday-of-October clock change, **When** an hour repeats, **Then** the UTC instants and elapsed hold length remain correct, with no extra holding hour or duplicate reservation. Both transitions must pass in Arabic and English.
4. **Given** existing daytime-slot and no-cross-midnight rules, **When** preparing these cases, **Then** the booking lifecycle/hold spans the transition; tests do not invent an invalid overnight session. Local calendar grouping and weekly days off use the session's Cairo date, not its UTC date or device zone.
5. **Given** any new screen at 360, 768 or 1280 pixels in either language, **When** used by keyboard/touch, **Then** it has no horizontal page scroll, labelled fields, visible focus and targets of at least 44 pixels. On narrow screens, the reservation form is one column, its summary is ABOVE the form, and the compact client strip retains all seven day tiles with smaller dates and a dot instead of the count pill, using existing responsive shell components.

### Edge Cases

- Stale selection after sign-in, another hold, a closure or a changed notice window: revalidate and refuse without substituting a slot.
- Double click, reload or retry after a lost response: one booking with its original deadline.
- Unknown profile/slot, mismatched slot owner or forged client identity: no booking or private-data disclosure.
- Missing prices/policy: no invented defaults and no reservation ready for payment. 005 uses synthetic fixtures for development/tests; real professional settings screens are required before production booking.
- Price or policy changes before submission: show new terms and require fresh explicit acceptance before any hold, including when terms change again before resubmission.
- Missing separate privacy consent: refuse the reservation even when cancellation/refund policy is accepted. Privacy wording/retention/deletion remain owner-to-supply production prerequisites.
- Receipt pending at deadline: slice 006 must escalate according to the brief rather than automatically confirm or blindly reopen the slot.
- A hold expires before slice 006 exists: release ownership is assigned below; 005 alone is not a complete live payment journey.
- Missing biography/career: hide the entire section without placeholders. No reviews: show a small neutral DRAFT line. Never disclose licence numbers or invent a session-language claim.
- Guest details match an account: this alone cannot authenticate, attach the booking or expose account existence. Optional sign-up leaves the booking guest-owned until verified email ownership; unfinished sign-up never prevents booking.
- Suspension remains an unresolved owner policy from slices 003/004. Do not add a separate condition beside the visibility gate.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001 — Discovery**: Support the directory/profile/picker journey for guests and signed-in clients, name-or-specialty search, and role/specialty/professional-gender filters from brief sections 3, 6 and 12a. All selected filters must match; order alphabetically by name in the interface language. Favorites-only is deferred until favorites exists. No price/rating ranking.
- **FR-002 — Public content**: Support public name, handle, professional role, specialties, experience, optional gender, actual prices, biography/career content and genuine published ratings when available. Reuse slice 003's existing badge rule without redefining it. Never publish application documents, private contact details, notes or closure reasons. Licence numbers are private and never shown to clients. Hide missing biography/career sections entirely without placeholders; show a small neutral DRAFT line when there are no reviews. No "unverified" label or badge explanation/tooltip. Session-language claims require professional-supplied data.
- **FR-003 — Visibility**: Client-facing slot listing MUST call `canShowAvailabilityToClients` from `src/lib/availability/visibility.ts` with authoritative server-obtained professional data, following [the slice 004 contract](../004-availability/contracts/visibility-check.md). Submission MUST recheck that same gate. This spec neither restates nor changes its condition. Future changes belong in its single shared source, never in callers.
- **FR-004 — Eligibility**: Offer/accept only open slots satisfying current shared availability, weekly-day-off, closure, future-time and notice rules. Recheck at the write boundary, not just on display. Show actual duration and Cairo time rather than design samples.
- **FR-005 — Notice**: Apply brief section 7's standard/short-notice boundaries in US1.4, opt-in default off and two-hour floor. For opt-in short notice, the upload cutoff at creation is the earlier of configured hold expiry and one hour before the session. After upload, review is due within 60 minutes and always before session start; escalation is 30 minutes after upload (006 owns review/escalation).
- **FR-006 — Form**: Require name, Egyptian mobile, email, individual/couple type, policy acceptance and a separate personal-data-processing consent checkbox; notes are optional, maximum 500 characters. Reuse existing shared normalisation/validation. No client gender. Support guest booking and existing sign-in with return-to-selection and client prefilling. Optional create-account uses existing sign-up with email confirmation and return to the reservation. Initially reserve as a guest; attach only after verified email ownership. Booking never depends on finishing sign-up. Matching contact details alone cannot attach or reveal an account.
- **FR-007 — Snapshots**: At booking creation, record the selected type's price, exact accepted policy text and acceptance time. Later edits cannot change them. Show the full policy before acceptance, including brief section 7's mandatory refund floor. Client-cancellation tiers belong to the professional's policy, not invented platform tiers. If price or policy changed since display, show the new terms and require fresh explicit acceptance before any hold.
- **FR-008 — Held write**: Successful submission creates an `awaiting` booking and writes `held` onto its existing slot as one indivisible outcome. Selection/sign-in do not hold. Failure leaves neither orphan booking nor orphan hold. Return a unique `TH-` plus five no-lookalike characters reference and truthful awaiting-payment summary.
- **FR-009 — Deadline**: Hold starts at booking creation. Preserve the decided professional setting of 1–72 whole hours, default 24; use the earlier of that interval and the receipt deadline. Standard deadline is 12 elapsed hours before the session. Save/show actual expiry. For short notice, use the earlier of configured hold expiry and one hour before the session as the receipt-upload cutoff; distinguish this from the post-upload review deadline in FR-005. Pending review remains subject to FR-014, not automatic release at the upload cutoff.
- **FR-010 — Single ownership**: Concurrent clients/retries cannot create multiple active bookings for one slot or extend an existing hold by resubmission. Double-booking MUST be prevented by a database constraint, as the constitution requires, not application checks alone. This is a required guarantee, not a schema plan.
- **FR-011 — B-02**: Booking and weekly-day-off/closure writes MUST preserve one invariant across overlapping check/write windows: no successful booking occupies a newly closed period, and no successful closure/day-off change covers a held/confirmed session. Both operation orders, including insertion after the closure protection read, MUST meet US3.1–2. A booking-time recheck alone is insufficient if a conflicting closure can still commit afterward.
- **FR-012 — Protection**: Availability changes and billing blocks MUST NOT cancel, block, overwrite or remove authorised access to confirmed sessions or joining links (Principle IV). Overlapping closures/day-off edits are refused for held sessions too. Future billing integration must stop new bookings through shared rules while preserving confirmed sessions; this step does not invent/extend the existing visibility condition.
- **FR-013 — Confirmed write**: Slice 005 owns reservation and shared slot-state lifecycle requirements. The slot moves to `confirmed` together with its booking only when slice 006's authorised receipt-review flow confirms it with a valid per-booking `https://` joining link. Holding, opening payment or uploading a receipt never confirms. Normal confirmation is by the owning professional accepting the receipt. Internal escalation authority belongs to slice 006 under the brief, not to this slice's reservation action.
- **FR-014 — Release**: Slice 006 cancellation/expiry returns the associated slot to `open` together with the booking state change. Reopening never bypasses current eligibility rules. Stale expiry/retries cannot release a confirmed or newer held booking. Pending review follows escalation, not unconditional expiry. Slice 006 owns user actions and timed processing; it must use the shared lifecycle rules defined here.
- **FR-015 — Money/time**: All amounts are integer piastres (100 per EGP), never floating point. Apply the existing whole-EGP 50–5000 price rule to professional type-specific prices and store in piastres. All timestamps are UTC; display and local calendar rules use IANA `Africa/Cairo`, never a fixed offset. Cover both DST transitions in US4.
- **FR-016 — Copy**: Arabic at `/`, English at `/en`; gender-neutral translation-file strings, Western digits and correct RTL/LTR. Professional-authored content remains in its authored language per the brief. Every new Arabic/English string, including errors, empty states, race refusals, short-notice and handoff messages, is **DRAFT — pending owner approval**. No final wording/legal policy is approved here.
- **FR-017 — Shared rules**: Each business rule has exactly one shared rules module, reused by client/server as applicable (Principle VI). Call existing validation, availability, visibility and badge rules; do not copy conditions into forms, queries or endpoints. Share slot lifecycle rules with 006. Server decisions remain authoritative; every new validation rule has Arabic/English messages.
- **FR-018 — Privacy**: Enforce ownership/access on the server for every booking read/write. Notes remain private to the owning professional. Receipts, documents and guest-tracking work are not public discovery content. Require separate consent to processing personal data, distinct from the cancellation/refund checkbox. Consent text, retention periods and deletion rules are DRAFT / owner-to-supply and must be supplied and approved before production release; invent no period, legal promise or final wording. Record professional/legal review as a follow-up.
- **FR-019 — Presentation**: Use existing design-system tokens/components, no native date/time/select pickers, responsive required widths, keyboard access, labels, visible focus and 44-pixel targets. Frozen references remain unchanged. Use a single-column narrow-screen reservation form, summary ABOVE it and compact seven-day client strip (smaller dates, count pill replaced by a dot), built from existing responsive shell components.
- **FR-020 — Verification**: The eventual slice requires rule tests and relevant Chromium journey coverage, especially contention, closures/day-off races, retries, snapshots, DST and protected sessions. This clarify step creates no tests/code and runs no application checks or database operations. 005 shows the reference/deadline on screen only; client/professional booking-created emails are decided and delivered with 006 notifications before the combined journey goes live. Guests need the emailed reference to find their booking later.

### Key Entities *(include if feature involves data)*

- **Public professional view**: Supported public content, type-specific prices, existing badge result and genuine review summary; not application documents. Licence numbers remain private; settings/profile readiness is an external production prerequisite under Q3.
- **Availability slot**: Existing identity, professional, UTC start, duration and `open`/`held`/`confirmed`/`blocked` state. Weekly days off and closures remain separate existing availability concepts with private reasons.
- **Booking**: Reference, slot/professional, guest contact or authenticated client association (optional guest sign-up attaches only after verified email ownership), session type, price in piastres, accepted policy/time, separate personal-data-processing consent, optional private notes, UTC creation/expiry/deadline and booking status. Booking status and slot state are distinct.
- **Session link**: Per booking, supplied during confirmation and revealed only afterward; not a public profile field or fixed video-provider promise.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Guests and signed-in clients each complete discovery through an awaiting-payment reservation in both languages at all three required widths in acceptance testing; guests need no account.
- **SC-002**: 100% of controlled contention/replay cases produce at most one active reservation per slot, with no replay extension.
- **SC-003**: 100% of weekly-day-off and whole-/part-day closure races in both interleavings satisfy US3; zero successful holds coexist with a newly conflicting closure. B-02 is not verified fixed until these pass.
- **SC-004**: 100% of snapshot checks retain the accepted terms after later settings edits, and all mid-form price/policy changes require fresh explicit acceptance before any hold; every successful reservation shows actual expiry rather than a fixed 24-hour promise.
- **SC-005**: Both DST transition cases pass in both languages with zero one-hour drift, duplicated holds or changed UTC instants.
- **SC-006**: Every tested destructive availability edit over a held/confirmed slot is refused; billing blocks preserve confirmed-session joining access.
- **SC-007**: Zero licence numbers, private notes/documents, closure reasons or other clients' bookings appear through public/unauthorised reads. Every false visibility-gate result suppresses slots and rejects submission.

- **SC-008**: All guest-account cases preserve the reservation without completed sign-up; zero attachments or account-existence disclosures occur from matching contacts alone.
- **SC-009**: Every reservation requires both distinct acceptances. Production release is blocked until the owner supplies and approves consent text, retention periods and deletion rules; professional/legal review remains a recorded follow-up.
- **SC-010**: Short-notice acceptance cases cover 2 hours, an interior value and 14 hours with opt-in on/off, both cutoff limits, and the 006 review/escalation boundary. No 005 booking-created email is claimed; combined release requires 006 notifications.

## Assumptions

- Q1–Q9 above are the owner's supplied decisions, not recommendations. Draft copy and production prerequisites remain explicit.
- Slices 001–004 supply the shell, languages, sign-in, approval, shared validation and availability. Slice 003 explicitly deferred biography, handle, prices, policies, gender and payment settings; 005 consumes supplied values and uses synthetic fixtures for development/tests; real professional settings screens are a prerequisite before production booking.
- [Slice 004 B-02](../004-availability/research.md) is covered by FR-011/US3. This closes the missing specification requirement, not the runtime defect. Its older backlog file is not edited or falsely marked fixed.
- Specify used `.claude/skills/speckit-specify/SKILL.md` and the composed spec/checklist templates. Clarify follows `.claude/skills/speckit-clarify/SKILL.md`; all nine answers were supplied by the owner, with zero questions asked. No extension hooks are configured. Checklist wording/notes are retained as specify-stage history under the clarify skill's checkbox-only rule; this spec records the current decisions.

## Slice 005 / Slice 006 boundary

| Journey point | Booking / slot | Owner |
| --- | --- | --- |
| Browse, select, sign in, enter details | No booking; slot open | 005 |
| Accept policy and separate data-processing consent; submit successfully | `awaiting` / `held`, snapshots and deadline saved | 005 ends with reference and handoff summary |
| Transfer instructions and receipt upload | `awaiting` then `review` / `held` | 006 begins at payment page; money goes directly to professional |
| Professional accepts receipt with joining link | `confirmed` / `confirmed` together | 006 invokes shared booking lifecycle rules |
| Rejection/re-upload/deadline escalation | `rejected` or `review`, protected hold according to review flow | 006; Q4 sets the upload cutoff, 60-minute review window and 30-minute escalation |
| Permitted cancellation or expiry | `cancelled` or `expired` / `open` together | 006 invokes shared lifecycle rules; confirmed protection applies |

006 owns payment/status/tracking pages, receipt storage/review, review decisions, timed expiry/escalation, refund recording and confirmation/link email. Commission billing is separate; holding accrues none. The brief's internal force-confirm path must be reconciled with the constitution's professional-confirmed commission rule in 006; this slice does not silently equate them.

Review creation, favorites management, referral campaigns, reminders, profile/settings editing and billing operations are not silently added to 005. Q1–Q3/Q8 record decisions and dependencies. Real professional settings screens, owner-approved privacy text/retention/deletion rules, and 006 booking-created emails are prerequisites before production release. Slice 005 alone must not claim a live end-to-end payment journey while 006 is absent.

## Conflicts and reference gaps

The brief wins in all design conflicts; frozen references remain unchanged.

| Reference | Conflict or gap | Treatment |
| --- | --- | --- |
| `design/screens/slots-web.dc.html:50` | Fixed `UTC+02:00`, 50-minute session and Zoom claims | IANA Cairo by instant, actual duration, online-session wording; brief sections 1/6/12.3/15 allow per-session provider links. |
| `reserve-web.dc.html:86–89`, `reserve-account-web.dc.html:81–84` | Always promises a 24-hour hold | Actual shortened deadline under brief section 7; Q4 resolves short notice. |
| Directory/profile/picker/reservation designs | Feminine Arabic, desktop layouts and absent full English equivalents | Brief sections 1/10 require gender-neutral bilingual responsive screens. Q6 approves the narrow layout; new copy is DRAFT. |
| `therapists-web.dc.html:42–63`, `therapist-public-web.dc.html:39–76` | Specialty-only controls, sample ratings/dates, individual-price/50-minute summary; missing role/gender controls | Apply brief sections 6/12a, real data and type-specific pricing. Apply Q1–Q2's decided public-content rules and directory controls/order. |
| `policy-web.dc.html:41–46` | Reschedule action, refund turnaround placeholders and fixed presentation without mandatory refund floor | Brief section 7 excludes rescheduling, requires full-refund floor and leaves client-cancellation tiers to professional policy. No invented refund period or platform-executed refund promise. |
| `reserve-web.dc.html:77` versus existing accounts | Email-set-password promise differs from implemented password-at-sign-up journey | Use existing sign-up and email confirmation with return to the guest reservation; attach only after verified email ownership (Q5). |

Design references without a directory prefix above are under `design/screens/`. Sample values are mock-data gaps, not official policy. Brief section 4.1's blanket expiry wording is qualified by section 7's pending-review escalation. Section 4.6's profile-level session-link shorthand is superseded by sections 6/12.3's per-booking link. The clarify step records Q4 in brief section 7 in a separate commit; other brief content is unchanged.
