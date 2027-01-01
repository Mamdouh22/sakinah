# Sakinah (سكينة) — Product Brief

> Input for Spec Kit. This describes **what** the product is and the rules it must follow. It deliberately says nothing about the tech stack; that is decided later in `/speckit.plan`.
> **Updated 31 December 2026 (Slice 006 Phase 1 source alignment, T002–T004):** records the approved post-approval profile/Settings, creation-time payment evidence and combined-slice sequence from `specs/006-settings-booking-journey/spec.md` Q1–Q14/B01–B12. Account/application rules and historical evidence remain unchanged. This is source reconciliation only: Phase 2 source items, legal/copy/privacy/consent/retention/visual gates and separate release approval remain outstanding; booking/consent release flags remain false.
> **Updated 27 December 2026 (slice 005 Q4):** for opt-in short-notice bookings, the receipt upload cutoff shown at booking creation is the earlier of the configured hold expiry and one hour before the session. After upload, review is due within 60 minutes and always before the session starts, with escalation 30 minutes after upload. Section 7 records this decision.
> **Updated 13 December 2026 (professional onboarding decisions, from `specs/003-professional-onboarding/spec.md`):** the **licence number is optional** at application, and the **verification badge** is shown only when a licence number was entered and the admin ticked the licence check; the admin may approve without it, with no badge. The **professional role is granted only at admin approval**; before that the account has an **applicant** status, and after a rejection it is **kept** as `rejected`. The professional application is a **separate form** from client sign-up. A **provisional specialties list** is added (section 6). Review time stays **one working day**. Sections 2, 3, 4.5, 6, 7, 8 and 12 (item 6) reflect this.
> **Updated 22 November 2026:** the MVP is now bilingual (English and Arabic) and all copy is gender-neutral. Sections 1, 3, 6, 8, 10, 12, 13 and 14 reflect this. The design files and Design System still show the older Arabic-only, feminine-form version; section 10 lists what must change.
> **Updated 3 December 2026 (final answers round):** questions 3, 6, 7, 8, 11, 12, 13, 15 and 12a are now answered. Three consequences worth reading before building: the **session link is per session, not per professional** (section 6), **professionals set two prices** (individual and couple), and **the professional's gender is public and filterable**. Sakinah is **not yet a registered company**, which blocks issuing invoices — see `commission.md`.
> **Updated 3 December 2026 (earlier):** cancellation, refunds, the receipt-review deadline and short-notice booking are decided — see section 7. **Client gender is no longer collected at all** (question 14 closed): it had no stated purpose, and sensitive personal data with no purpose should not be stored. Professional approval is wholly owned by the internal Sakinah team (question 6 closed). Questions 1, 2, 5, 6, 10 and 14 are closed; 3, 7, 8 and 12 have proposed defaults awaiting a yes; only 9, 13 and 15 remain genuinely open.
> **Updated 3 December 2026:** professionals now have a **role** (`therapist` or `psychiatrist`). The MVP launches with therapists only, but the field, labels, directory filter and licence checks are built for both from day one, so adding psychiatrists later is configuration rather than a rebuild. Pricing plans, the commission ledger and the billing screens are in `commission.md`.
> **Updated 26 November 2026:** the MVP is now a **responsive web app** (mobile, tablet and desktop). The design files are still desktop-width only. Sections 1, 10, 12, 13 and 14 reflect this.
> Items marked **[Decided]** come from the finished design and prototype. Items marked **[Assumed]** are my reading of the design and need confirming. Items under **Open questions** are not decided at all.

## 1. Product in one paragraph

Sakinah is a bilingual (English and Arabic) web app, with right-to-left layout in Arabic, where clients book online therapy sessions with independent therapists in Egypt. A client picks a therapist, picks a time slot, pays manually (InstaPay or Vodafone Cash), and uploads a receipt. The therapist reviews the receipt and confirms, and only then does the client receive the session link by email. Therapists manage their own profile, working hours, days off, prices, policies and clients. A small internal team approves therapists before they appear in the directory.

- Languages: **English and Arabic** in the MVP. Users switch language from the header (and from account settings once signed in). The choice is remembered. Arabic is the source language of the current design; English is new and every screen needs an English version. [Decided]
- Direction: Arabic is RTL and English is LTR, so every layout must mirror. Times, booking codes and handles stay left-to-right inside Arabic text. [Decided]
- Tone: **gender-neutral copy** in both languages. No feminine or masculine forms when addressing clients or therapists. In Arabic use neutral wording (nouns, plural, or infinitive forms instead of gendered commands), in English use plain "you". Example: instead of the feminine command «احجزي جلسة» write the noun form «حجز جلسة» or «حجز موعد». Avoid masculine commands too (such as «ابدأ»); use nouns or the plural «يمكنكم…» only if the content guide allows it. [Decided]
- Region: Egypt. Time zone `Africa/Cairo`. Currency EGP. Egyptian mobile numbers. [Decided]
- Platform: **responsive web app** in the MVP. Every screen must work on mobile, tablet and desktop browsers, in both English (LTR) and Arabic (RTL). No native apps. [Decided]
  - The current design files only show desktop-width layouts (1280px). Mobile and tablet layouts still need to be designed; see section 10, item 6. [Decided]
  - Suggested breakpoints: mobile from 360px, tablet from 768px, desktop from 1280px. [Assumed — confirm with design]
- Sessions are online (Zoom-style video link). In-person is not in the MVP. [Decided]

## 2. Who uses it

| Role | What they do | Account? |
|---|---|---|
| Guest client | Browses therapists, books and pays, tracks the booking by code | No account needed. Email and phone are required on every booking. |
| Signed-in client | Same, plus favorites, booking history, reviews, saved details | Yes (email or phone + password) |
| Professional (therapist or psychiatrist) | Profile, availability, days off, bookings and receipts, clients, notes, referral links, billing, settings | Yes. Applies through a separate professional application form; the account is an applicant until internal approval grants the professional role |
| Internal reviewer | Approves, rejects, or asks for more info on therapist applications | Internal tool, not visible to others |

## 3. MVP scope

**In scope**
1. Discover therapists (directory with category filter and search, public profile with ratings).
2. Book a session as a guest or a signed-in client, with a held slot.
3. Manual payment with receipt upload, therapist review, confirmation, rejection, expiry, cancellation.
4. Booking status pages for each state, for guests and signed-in clients. Guests look up a booking by code plus email or phone.
5. Client account: profile, settings, change password, delete account, favorites, history, review after a session.
6. Therapist onboarding: separate application form with ID document, optional licence number and optional certificates, internal review, approved / needs info / rejected states.
7. Therapist workspace: bookings and receipts, calendar, availability, days off and blocks, share availability, professional profile, clients list, client file (sessions, private notes, treatment plan), referral links, settings and policies.
8. Reminder and confirmation emails.

**Out of scope for the MVP** [Assumed — confirm]
- Online card payments or payouts (payment is manual).
- Native mobile apps, languages other than English and Arabic, in-person sessions, group sessions.
- Chat, video hosting (the therapist supplies the session link), prescriptions, insurance.

## 4. Core flows

### 4.1 Guest booking (the main path)
1. Visitor opens a therapist's public profile, picks a day and a time slot.
2. Chooses "continue as guest" or "I have an account" (sign in, then returns to the booking).
3. Reservation form: name, mobile, email, session type (individual / couple), optional notes (max 500 characters), explicit cancellation/refund-policy acceptance and separate data consent. Optional "create an account" tick. Payment instructions are first shown after booking creation, not on this form.
4. Submitting creates a booking with status **awaiting payment** and **holds the slot** only when current booking prerequisites are complete and the current offer/acceptances pass. The configured hold defaults to 24 hours but the actual cutoff follows section 7.
5. Payment page shows the saved price and only the valid configured InstaPay/Vodafone Cash methods saved with that booking at creation, with matching copy buttons and a receipt upload. One valid method is enough; later Settings changes never replace these instructions.
6. Client uploads a receipt (JPG, PNG or PDF, up to 5 MB). Status becomes **under review**.
7. Therapist opens the receipt: **confirms** (client gets the session link by email) or **rejects with a reason** (client may upload again before the hold ends).
8. If no receipt is confirmed before the hold ends, status becomes **expired** and the slot reopens.

### 4.2 Signed-in booking
Same as 4.1 with name, mobile and email prefilled from the account, and status pages inside the client sidebar layout. Screens are the `*-account-*` versions.

### 4.3 Tracking a booking (guest)
Enter a booking code (`TH-` plus 5 characters) and either the email or phone used. Match shows the status page. No match shows a "not found" page.

### 4.4 Cancelling
Client can cancel a booking from its status page, with the therapist's policy shown first. A cancelled booking reopens the slot. Refund rules come from the therapist's policy text. See open questions.

### 4.5 Therapist onboarding
Apply through the **separate professional application form**, not the client sign-up (an applicant never has the client role, and an existing client account cannot convert): name, email, mobile, specialties chosen from the fixed list in section 6, years of experience, ID photo, **optional licence number**, optional certificates. The application becomes reviewable **only after the applicant confirms their email**; an application whose email is never confirmed is removed with its documents by the 7-day cleanup in section 7. → "under review" page (answer within one working day) → internal reviewer opens the application, ticks the identity check, and the licence check where a licence number was entered, then **approves**, **asks for more info**, or **rejects** → therapist sees the matching status page and gets an email. The reviewer may approve without ticking the licence check; the professional is then approved **without** the verification badge. The badge is shown only when a licence number was entered and the licence check was ticked at approval. Adding the badge later is a separate admin action that is not built yet. The professional role is granted **only at approval**; a rejected account is kept (see section 6). Approved therapists appear in the directory.

### 4.6 Therapist daily work
- **Bookings and receipts:** filter by status, open a receipt, confirm or reject with a reason.
- **Availability:** week grid, add a slot (day, start time, duration), remove or block a slot, share availability.
- **Days off and blocks:** one page for weekly days off, whole days, and part of a day, each with a private reason.
- **Calendar:** week view and heat-month view of confirmed, pending and open sessions.
- **Clients:** list with filters and export, client file with sessions, private notes (can be shared with the client) and treatment-plan goals.
- **Profile:** independently editable public display name, optional handle/bio/gender, required specialties/experience and separate ordered education/work entries. Valid owner edits publish immediately without internal review; account/application evidence, role, approval and badge remain protected. Licence changes use existing support/internal review, not a self-service evidence editor. See sections 6 and 8. Review moderation belongs to its existing separate scope. No profile photo field and no "show me in the directory" toggle yet — see section 12, items 16–17.
- **Referral links:** campaign links of the form `sakina.app/r/<handle>/<campaign>` with an optional expiry, copy and WhatsApp share, and a landing page for visitors.
- **Settings:** separate individual/couple prices, hold duration, short-notice opt-in, InstaPay address, Vodafone Cash number and Arabic/English cancellation/refund policies with existing language fallback. Incomplete booking setup may be saved; malformed nonblank input refuses the whole save. Only the owning approved professional edits these values. The session link is per booking and entered at confirmation, never a profile-wide Settings field. See sections 7 and 8.

## 5. Screens

58 designed screens, listed with file names in `design/screens-index.md`. Seven groups: Landing and discovery; Authentication; Guest booking; Signed-in client booking; Client account and reviews; Therapist onboarding; Therapist workspace. Every screen is in `design/screens/` as a source file. The same screen often exists twice, once for guests and once for signed-in clients (`-account-` in the name).

## 6. Domain model

**Professional role** — one field, two values, present from day one:

| | `therapist` (أخصائي نفسي) | `psychiatrist` (طبيب نفسي) |
|---|---|---|
| Live in the MVP | Yes | No — the field exists, registration is closed |
| Licence checked at review | Psychology practice licence | Medical syndicate registration and psychiatry classification |
| Can prescribe | No | Yes (prescriptions are out of MVP scope either way) |
| Name prefix | none | «د. » |
| Typical session price | lower | higher |

What this means for the build. The directory filter, the application review checklist, the public profile heading and every string that names the professional must read the role instead of hard-coding «أخصائي». No copy a psychiatrist will later read should say "therapist". Clients will need to filter by role once psychiatrists exist, because someone seeking medication needs a doctor while someone seeking talk therapy needs a therapist, so build that filter now even while it offers one option. Admission is also per role: an applicant picks a role and the reviewer checks the licence type that role requires.

**Professional**: id, **role (`therapist` | `psychiatrist`, required)**, **gender (optional, public)**, **price_individual and price_couple**, **accepts_short_notice (default off)**, independent public display name, optional handle/bio, specialties, required years of experience, licence number (e.g. `PSY-12345`, **optional and private**), **account status** (see below), verification badge (derived, not stored; see below), approval status, hold hours, payment details, policy text, ordered education/work entries, rating summary. Exact editor limits are in section 8. Session links belong to bookings.

**Post-approval editing — Slice 006 Q1–Q14/B01–B07:** only the owning approved professional may read private editors or save their values, with authority checked on the server. Public display name is independent of account name and historical application evidence. Valid specialty/experience edits appear publicly immediately without internal review. Post-approval specialties may be listed, custom or mixed, require at least one total and have no maximum count; the application still requires 1–5 listed specialties. Directory text search also matches custom labels; selectable specialty filters remain the existing Sakinah list, with existing combined filters, controls and alphabetical ordering preserved. Custom-only professionals remain discoverable when otherwise eligible. Public projection excludes private payment destinations, contact and licence evidence.

Education/work entries remain separate, retain the professional's chosen saved order and render as plain text. Optional bio, gender, handle and career sections are omitted when absent, without invented content; those omissions alone do not prevent discovery. Historical canonical handles stay reserved to the same professional and resolve to their current visible profile through successive renames. Clearing uses the existing ID-based URL; reclaiming one's own previous handle is allowed. Another professional cannot claim any current/historical canonical handle. Existing visibility and booking-access protections apply to every old link.

Licence-evidence changes are requested through existing support for internal review. A request alone changes no role, approval or verification badge; existing approved evidence stays effective until replacement approval. Licence numbers remain private. A dedicated submission/review interface is deferred. Editable profile values never overwrite account names or historical/approved application evidence.

**Professional account status and verification badge** [Decided 13 December 2026]:
- Applying as a professional creates an account with the status **`applicant`**. It is neither the client role nor yet the professional role. The applicant signs in and sees an "application under review" page (or the matching needs-info or rejected page), never an error or a blank page, and can open nothing else.
- On approval the status becomes **`professional`**. The professional role is granted only by server code at approval, never at sign-up and never by a public form.
- On rejection the status becomes **`rejected`** and the account is **kept**, not deleted. This is what lets a rejected applicant re-apply freely and lets the reviewer see how many times they were rejected before (section 12, item 6).
- This adds a fourth account status beside the three roles (client, professional, admin) of `specs/002-accounts-sign-in`; that spec's role list, sign-in landing logic and access guards need a follow-up amendment.
- **Verification badge:** shown next to an approved professional's name only if a licence number was entered and the admin ticked the licence check during approval. It is worked out from current state, not stored. It is removed if the account is later suspended or the licence is revoked. The admin may approve without verifying the licence, and the professional then has no badge. Adding the badge later is a separate admin action (not built yet).

**Specialties** [PROVISIONAL — needs content-owner review before launch]. A fixed, Sakinah-owned, bilingual list. Applicants choose from it and cannot add their own.

| English | Arabic |
|---|---|
| Individual therapy | علاج نفسي فردي |
| Couples therapy | علاج نفسي للأزواج |
| Family therapy | علاج أسري |
| Child & adolescent therapy | علاج نفسي للأطفال والمراهقين |
| Addiction treatment | علاج الإدمان |
| Trauma & PTSD | علاج الصدمات |
| Anxiety & depression | القلق والاكتئاب |
| Career & life coaching | التدريب الحياتي والمهني |

"Psychiatric consultation" was considered and intentionally left out for now: only therapists can register at this stage, not psychiatrists.

**Client**: id, name, mobile, email, password (accounts only), preferred language, favorites, notification preferences.
- **No gender field.** It was considered and dropped: there was no context in the product that used it, and collecting sensitive personal data without a purpose creates a consent obligation and a retention liability for nothing. If a use for it ever appears, it comes back with a written purpose first, not the other way round.

**Slot**: therapist, date, start time, duration (30–120 minutes; the design uses 50), state.
- Slot states: `open`, `held`, `confirmed`, `blocked`.
- Times are picked in 15-minute steps. Start time range in the design: 6:00 AM to 10:00 PM. A slot can't cross midnight, can't be in the past, can't overlap another slot, and can't sit on a day off or blocked range.

**Booking**: code (`TH-XXXXX`, 5 characters from a no-lookalike alphabet), slot, client details (name, mobile, email), session type, **price snapshot (from the professional's price for that session type)**, **accepted policy text snapshot**, **session link (set by the professional, revealed after confirmation)**, notes, status, receipt file, rejection reason, created time, guest or account.
- New bookings also save **creation-time payment instructions** containing only current valid configured methods, alongside separate immutable policy/floor and data-consent acceptance/version/language evidence. Settings, handle or payment-destination changes never rewrite existing booking identity, accepted evidence, price, instructions, notice class, original hold/cutoff, session time or confirmed entitlement. Missing original legacy instructions remain explicitly unknown; current payment details must never be backfilled as historical evidence. Any legacy-booking inventory requires separate authorisation, then an owner remediation/activation decision; real database/storage access additionally requires a fresh explicit yes at that moment.
- The **session link lives on the booking, not on the professional**. One session can run on Zoom and the next on Google Meet, chosen per client. It is a plain `https://` URL, validated only for format; no video-provider integration.
- **The link is mandatory to confirm.** The professional enters it as part of the confirm action, and confirmation is blocked without a valid `https://` URL. This makes a confirmed booking with no way to join structurally impossible, rather than something a reminder has to chase.
- The **price snapshot** and the **policy snapshot** are taken at booking time so that later changes to the professional's settings never alter an existing booking or a past dispute.
- Booking statuses: `awaiting` (payment), `review` (receipt uploaded), `confirmed`, `rejected` (receipt mismatch, can re-upload), `expired` (hold ran out), `cancelled`.

**Day off / block**: therapist, date, whole day or from–to time, reason (private). Plus a weekly day-off list (default Friday and Saturday).

**Review**: booking, rating 1–5, text, shown or hidden by the therapist. Only for sessions that took place ("verified session").

**Client file** (therapist-owned): notes (private by default, optional share with client), treatment-plan goals with a review date.

**Referral link**: therapist, campaign name (3–60 chars), target (profile page or list of open slots), optional expiry (none, 1 week, 30 days, 90 days).

**Therapist application**: documents (ID, optional certificates), optional licence number, reviewer checks (identity, and licence where a number was entered), decision, reason or requested info. Reviewable only after the applicant's email is confirmed.

## 7. Business rules

### Pricing and billing
Two plans for professionals: pay as you go at 15% of each confirmed session, or a monthly subscription at 999 EGP. The full model lives in `commission.md` — accrual rules, plan switching, the manual subscription payment flow and the internal confirmation queue. The short version is that a professional lands on pay as you go by default once approved, commission accrues only on a booking they themselves confirmed, and moving to the subscription is a manual transfer that an internal reviewer confirms before it takes effect at the start of the next period.


### Slots and holds
- Booking a slot holds it for the therapist's hold duration (1–72 hours, default 24). While held it can't be booked by anyone else.
- A confirmed booking turns the slot to `confirmed`. Cancel or expiry returns the slot to `open`.
- A held or confirmed slot can't be deleted, blocked, or covered by a day off. The therapist must cancel the booking first.
- Past days, full days and days off can't be selected by clients.

### Days off and blocks
- Creating a day off or block hides every open slot in that range from clients, calendars and the heat month. Removing it brings them back.
- A closure that overlaps a held or confirmed session is refused, with a link to the bookings.
- Adding a slot on a closed day or range is refused with a link to the days-off page.
- Changing weekly days off is refused if it would cover a booked session.

### Receipt review deadline and short-notice booking

A receipt must never sit unreviewed until the session starts. The deadline is **relative to how far away the session is**, so that same-day booking stays possible.

| Session is | Flow | Professional must decide |
|---|---|---|
| more than 14 hours away | standard | by 12 hours before the session |
| 2 to 14 hours away | short notice | within 60 minutes of the receipt being uploaded, and always before the session starts |
| less than 2 hours away | not bookable | slots do not appear for booking |

The 2-hour floor exists because a transfer, a screenshot, an upload and a human review cannot happen in less.

**The hold shrinks to fit.** The hold is not a fixed 24 hours; it is `min(professional's hold setting, time until the receipt deadline)`. A session 20 hours away gives the client 8 hours to pay, not 24. The client always sees the real deadline, never a figure that cannot be honoured.

**Short-notice upload cutoff [Decided 27 December 2026 — slice 005 Q4].** For opt-in bookings from 2 up to and including 14 elapsed hours before the session, the receipt upload cutoff shown at booking creation is the **earlier of the configured hold expiry and one hour before the session**. The configured hold expiry is booking creation plus the professional's hold setting. After receipt upload, review is due **within 60 minutes and always before the session starts**, with escalation at half that window: **30 minutes after upload** if still under review. This separates the upload cutoff from the review deadline; a pending review follows the escalation rule below rather than automatic expiry at the upload cutoff. More than 14 hours remains standard booking; less than 2 hours remains not bookable.

**Short notice is opt-in.** A per-professional setting, `accepts_short_notice`, off by default. Only someone who actually watches their phone turns it on. Without it, their slots inside 14 hours are not offered. This is deliberately the professional's own decision rather than a platform guess, because the worst outcome is a client who needs a session today waiting for a reply that never comes.

**The client is warned before paying.** On a short-notice booking the payment screen states that confirmation may take up to an hour, and that if the session arrives unconfirmed the client is refunded in full. That promise is part of the mandatory floor below, so it is enforceable rather than decorative.

**If the deadline passes with the receipt still under review**, the booking escalates to the internal Sakinah team, not to an automatic outcome. The client sees "we are confirming with the professional". An internal reviewer can force-confirm or cancel. Automatic confirmation is unsafe because the money may never have arrived, and automatic cancellation punishes a client who paid and uploaded on time. A professional who repeatedly misses the deadline is penalised; that is the real enforcement, because no system can make a person click a button. Escalation fires at the deadline on the standard flow, and at half the window on short notice.

### Cancellation and refunds

Sakinah never holds the money, so a refund is always the professional transferring it back. The platform can state the policy, show it before payment, and record whether it was honoured — it cannot execute it. Everything below follows from that.

**Split by fault.** Cases where the client is not at fault are fixed by Sakinah and no professional can override them. Cases where the client chose to cancel are the professional's own policy.

**The mandatory floor — always a full refund, whatever the professional's policy says:**
- The professional cancels the session, at any notice.
- The session starts without a confirmed payment.
- The receipt is rejected and the client cannot resolve it before the session.
- A failure on Sakinah's side prevents the session.

**The professional's own policy** governs client-initiated cancellation. They write their own tiers in their settings, in whatever shape they want. The protection here is disclosure, not restriction: the full policy text is shown on the payment screen and the client ticks to accept it before paying. A professional with a harsh policy is free to have one and free to lose bookings over it.

**Disputes** are arbitrated by the internal team, using the receipt, the booking timeline and the policy text as it stood when the client accepted it — so the accepted policy text is **snapshotted onto the booking**, not read live from the professional's current settings. Otherwise a professional could rewrite the policy after the fact.

**Reschedule** is not in the MVP. It is the better outcome for both sides and should be the first thing added after launch, but it needs its own screen and the logic to release the old slot, so it is deliberately out of scope here.

### Payment and receipts
- Payment is outside the app (InstaPay or Vodafone Cash). The app only stores the receipt image.
- The professional supplies separate individual/couple prices, each a whole-EGP 50–5000 when provided, stored as integer piastres. Missing prices are not invented; incomplete setup cannot accept a new booking.
- The session link is shown to the client **only after** the therapist confirms payment, and is also emailed.

**Settings and reservation consistency — Slice 006 Q3–Q6/B08–B12:** valid owner payment-detail updates take effect immediately without internal approval. An incomplete draft may be saved with valid supplied values; a malformed nonblank value refuses the entire save, including all other changes and the terms revision. Required profile experience/specialties remain required. New bookings require both valid prices, valid hold/opt-in, at least one nonblank policy and at least one valid configured payment method. If prerequisites are missing at submission, create neither booking nor slot hold. Either payment method alone suffices; both may be configured. Format validation does not verify a destination's existence, activation or ownership.

Preserve the inherited shared professional write lock and parent → slot → booking → attempt/continuation order where applicable, with authority/time/eligibility rechecked after waiting. Either price, either policy, hold and short-notice changes update their terms revision atomically in the same transaction. A failed save changes neither values nor revision. Reservation and Settings races observe one consistent saved set; preserve database reservation uniqueness and exact-retry identity/original result. An identical no-change save does not advance acceptance revision. Stale price/policy offers require redisplay and fresh explicit policy acceptance plus separate data consent before any hold. Payment-only changes use valid methods current at creation under the same lock/transaction, but require neither renewed policy acceptance nor renewed data consent. Do not show instructions before creation or substitute current Settings into an existing booking.

**Unavailable saved destination — B12:** an already-paid entitled client may submit proof for the same eligible booking within its unchanged original cutoff even if the saved destination is no longer available. An unpaid client may use another method already saved with that booking or contact existing support. Never automatically replace instructions, cancel, extend deadlines or reopen a terminal booking. For this support path, B13–B19 apply: ordinary entitled client/guest/owning-professional cancellation is before start; staff intervention requires explicit booking-review authority, escalation/dispute context and attribution, with professional/internal 10–500-character trimmed cancellation reasons and optional client/guest reason up to 500. Post-start staff resolution/refund outcomes are distinct from ordinary cancellation/release. The professional reports refund amount/date/optional reference; client acknowledgement/dispute and authorised staff outcome remain separate, applying the mandatory floor and manually reviewed saved policy. Support contact grants no authority, internal force-confirm, receipt/private-note access or platform refund transfer. Insufficient receipt-dependent evidence leaves the dispute unresolved pending an approved process. This records B12's support boundary; broader Phase 2 source reconciliation S05–S09/S11 and final legal wording remain separately gated.

Existing bookings keep their original instructions and accepted evidence, including on return to upload. Settings/availability/public-visibility/billing changes cannot cancel, overwrite or remove authorised access to an already-confirmed session, its time or its per-booking link. Closure over a held/confirmed booking remains refused.

### Accounts and security
- Passwords: at least 8 characters with letters and digits. **Sign up requires both email and Egyptian mobile number. Login is mobile + password or email + password. No SMS or WhatsApp codes in the MVP.** Email is always on file, so verification, password reset and every confirmation go to the email. The mobile number is a second login identifier and a contact detail, not verified. Facebook/Google login is later. [Decided]
- An account whose email has not been confirmed is deleted automatically 7 days after it was created, by a daily scheduled job. This frees the email and mobile number, so no one can hold another person's details by signing up and never confirming. A confirmed account is never affected. [Decided 10 December 2026]
- A **professional application** uses its own form, separate from client sign-up. It creates an account with the `applicant` status; the professional role is granted only by server code at admin approval (section 6). The application becomes reviewable only after the applicant confirms their email, and the daily 7-day cleanup above also removes the application and its stored documents for an unconfirmed account. [Decided 13 December 2026]
- **Sign-in, session and link rules** [Decided 10 December 2026; same wording as `specs/002-accounts-sign-in/spec.md`]:
  - A confirmation link MUST work once, expire after 24 hours, and be replaced by any newer one.
  - A person whose email is unconfirmed MUST NOT be able to sign in. They MUST be told why and offered a resend.
  - The system MUST pause sign-in attempts for an identifier for 15 minutes after 5 failures within 15 minutes, and for an origin for 15 minutes after 20 failures within 15 minutes. A correct password during a pause MUST NOT bypass it. The pause MUST apply identically to identifiers with no account. The failure count MUST clear on a successful sign-in or completed password reset. The message MUST be the same in every case and link to password reset.
  - Sign-in MUST offer a "Stay signed in" tick box, unticked by default, on the sign-in screen. Unticked, the session MUST end when the browser closes or after 12 hours without activity. Ticked, it MUST last up to 30 days. For admin team accounts the tick box MUST be ignored (the screen cannot know the role before sign-in) and their session MUST end after 8 hours without activity. A session MUST also end on sign-out or password reset. When a session has expired, the person MUST be sent to sign in and then back to the area they were opening.
  - A reset link MUST work once, expire after one hour, and be replaced by any newer one. Requests MUST be rate limited.
- Deleting an account is blocked while the client has an upcoming session, and requires the password and a confirmation tick.
- Client notes and receipts are visible only to the therapist who owns the booking. The internal reviewer sees therapist documents; documents are never public.
- **Document links and application limits** [Decided 13 December 2026]:
  - A link to a stored document (application documents) MUST stop working 60 seconds after it is issued, and is issued only after a server check that the requester is the document's owner or the admin.
  - Applying MUST be limited to 10 submissions per origin per 60 minutes, with a 60-minute pause when exceeded. Email or mobile clashes on the application form MUST be limited to 10 per origin per 60 minutes, with a 60-minute pause. File uploads on the application form MUST be limited to 40 per origin per 60 minutes, with a 60-minute pause.

### Reviews and favorites
- A client can rate a session after it has taken place. The therapist can show or hide each review on their public page.
- Clients can favorite therapists; the directory has a "favorites only" view.

## 8. Validation (shared rules)
Validation uses one shared module for client and server, with messages in English and Arabic. The frozen prototype (`prototype-reference/sakina-store.js`, object `v`) supplies historical rules and Arabic wording to translate or neutralise; the live rules below govern the approved Slice 006 exceptions. Do not edit or import the prototype.
- **Name (except post-approval public display names below):** at least 3 characters, at most 100 characters, letters only (Arabic or Latin), at least two words. Account/application name validation remains unchanged. [Decided 13 December 2026]
- **Public display name (post-approval Settings only):** 3–100 characters using Arabic/Latin letters and spaces; single-word and multi-word names allowed. Valid owner edits publish immediately without changing account name or historical application evidence. No additional public-name restrictions are adopted.
- **Public biography:** optional, trim surrounding whitespace; blank clears/hides it, nonblank is 20–600 characters, displayed as plain text in its authored language without automatic translation.
- **Public handle:** optional, 3–30 Latin letters/digits/period/underscore/hyphen, canonical lowercase and stored without @. Unique across current and historical handles; clear/reclaim/history/visibility rules are in section 6. No reserved-name list is invented.
- **Education/work entry:** required trimmed title and institution/employer, each 1–150 characters; optional trimmed description up to 1,000; plain text. Optional whole start/end years from 1900 through the current Cairo calendar year inclusive, with end >= start when both exist. No months/days are required or fabricated; missing end is not “Present.” Preserve chosen display order, without automatic date sorting.
- **Mobile:** Egyptian format, 11 digits, starts with 010, 011, 012 or 015. Arabic-Indic digits are converted to Western digits.
- **Email:** standard format. Required on every booking and sign-up.
- **Password:** 8 or more characters, letters and digits. Arabic-Indic (٠-٩) and Eastern Arabic-Indic (۰-۹) digits in a password MUST be converted to Western digits (0-9) when the password is set (sign-up, reset), compared with its confirmation, and checked at sign-in, so the same password works from any keyboard. The "at least one digit" rule counts the converted digits. Nothing else in the password is changed (no trimming, no case change).
- **Booking code:** `TH-` plus 5 letters or digits.
- **Receipt file:** JPG, PNG or PDF, at most 5 MB.
- **Licence number:** optional at application. When entered: 2–5 letters, optional dash, 3–8 digits (e.g. `PSY-12345`).
- **Years of experience:** whole number, 0–60. [Decided 13 December 2026]
- **Post-approval experience:** required whole number 0–60; blank/fractional/out-of-range input is refused without substituting zero. Valid owner edits publish immediately.
- **Specialties (application):** 1 to 5, chosen from the fixed list in section 6. [Decided 13 December 2026]
- **Specialties (post-approval Settings):** at least one listed/custom/mixed specialty in total, no maximum count; custom-only satisfies the minimum. Trim custom labels, require 1–100 characters allowing Arabic/Latin letters, digits, spaces and punctuation, reject blanks and render plain text. Collapse trimmed exact/case-only duplicates, preserving first custom spelling unless the same label was explicitly selected as listed, in which case show that listed option once. Keep distinct similar labels; do not infer semantic equivalence or promote custom labels into listed options. Onboarding's 1–5 listed-only rule remains unchanged.
- **Application documents (identity document and certificates):** JPG, PNG or PDF, judged by the file's real content, at most 4 MB each. Exactly 1 identity document and up to 5 certificates. (Receipts keep the 5 MB rule above.) [Decided 13 December 2026]
- **Review reason (needs more information, reject):** required, 10–500 characters. Empty on approval. [Decided 13 December 2026]
- **Session link:** must start with `https://`.
- **Price:** whole number, 50–5000. **Hold hours:** whole number, 1–72.
- **Booking-settings drafts:** both type prices are required for booking, with no invented defaults; hold defaults to 24 and short notice off. Plain-text policy limit is 5,000 characters per language, preserving exact authored wording/line breaks and existing language fallback/mandatory floor; whitespace-only is absent. Both policies may be absent in an incomplete draft, but at least one is required for booking. Any malformed nonblank input refuses the whole save; drafts never relax required profile fields.
- **InstaPay (final B09 application-format rule):** trim surrounding whitespace from a provided address; require a nonempty prefix before exactly one @ followed by exactly `instapay`, compared case-insensitively. Reject internal whitespace, invisible characters and payment URLs; do not extract an address from a URL or strip invisible characters to make it pass. No 100-character cap, provider-specific prefix allowlist or extra prefix normalisation. Blank/whitespace-only optional input is absent. This checks format only, not provider recognition, existence, activation or ownership.
- **Vodafone Cash (B10):** preserve existing Egyptian-phone normalisation for local and +20 forms, converting Arabic/Persian digits and stripping formatting spaces/hyphens. Malformed nonblank input refuses the whole save. Format acceptance does not verify wallet existence, activation or ownership. One valid configured method is sufficient for booking; neither means no new booking/hold.
- **Text fields:** each has a minimum and maximum length, shown in the message.
- Errors show after the field is left or after a submit attempt, below the field, in plain, gender-neutral language (English or Arabic) that says what to fix.

## 9. Notifications
Email only. [Assumed — confirm exact triggers]
- Client: booking received, receipt received, confirmed (with session link), rejected (with reason), expired, cancelled, reminders 24 hours and 1 hour before the session, "rate your session".
- Therapist: new receipt to review, new booking, client cancelled.
- Therapist applicant: approved, needs more information, rejected.
- Preferences: confirmation and session link can't be turned off; reminders, payment updates and marketing tips can.

## 10. Design system and UI constraints
- The Design System is `design-system/sakina-design-system.html`. Treat it as the source for colors, type, spacing, components, writing style and validation display. The same tokens are in `prototype-reference/sakina.css` as CSS variables `--sk-*`.
- One light theme only. No dark mode.
- Fonts: Noto Sans Arabic with Noto Sans fallback (already covers English). Icons: Material Symbols Outlined. Western digits everywhere, in both languages.
- **Changes the design needs for this update** (the screens in `design/` do not have them yet):
  1. English version of every screen, with mirrored (LTR) layout. Arrows, chevrons, sidebar position, calendar direction, and the progress stepper must flip. The Design System already says which way arrows go in RTL; it needs the LTR equivalent.
  2. A language switcher in the header and in account settings (replaces the old "English" button, which was removed because it did nothing).
  3. Neutral rewrite of all Arabic copy that uses feminine forms, for example commands such as «احجزي»، «اختاري»، «ارفعي»، «قيّمي» and feminine address in headings, hints and errors. The Design System's Writing section and button "Do" rules must be rewritten to match.
  4. ~~A gender field on the client sign-up form.~~ **Dropped** — gender is not collected. See section 6.
  5. Placeholders such as `[اسم الأخصائية]` need English counterparts, and wording that says "the therapist" must work for any role.   6. **Responsive layouts** for every screen at mobile and tablet widths, in both RTL and LTR. At minimum: the header and language switcher collapse into a menu; the client and therapist sidebars become a drawer or bottom navigation; tables (bookings, clients) become stacked cards; the availability week grid and calendar get a narrow-screen view (for example one day at a time); the booking stepper, slot picker, dropdown and calendar components work by touch. The Design System needs breakpoints, grid and spacing rules per breakpoint, and mobile variants of its components.
- Primary color #3F5E4D, deep #284636, sage #8FA89B, canvas #FAF8F5, sand #F4EFEB; clay (#C47B5A, #9A5234, #7A3F22) marks review and warning states.
- Never use browser-native date, time or select pickers; the design has its own dropdown and calendar components. Browser focus rings and accessibility (labels, `aria-*`, 44px touch targets) are expected.
- Placeholders in brackets such as `[اسم الأخصائية]` and `[سعر الجلسة]` mark content the therapist or business provides. They are not final copy.

## 11. About the prototype
`prototype-reference/` holds the throw-away demo logic: a small in-browser data store that made the design interactive (booking, holds, days off, validation, dropdown helper). Use it to understand the **rules and wording**. Do not ship it. It saves data in the browser only, has no accounts, no email, no real payments, and a fixed "today" (Monday 9 November 2026, 08:00).

## 12. Open questions (decide during `/speckit.clarify`)
1. ~~**Refunds and cancellation**~~ **Decided** — see section 7. Fault-based split: Sakinah fixes a mandatory full-refund floor for cases the client did not cause; the professional sets their own tiers for client-initiated cancellation, shown and accepted before payment and snapshotted onto the booking. Refunds are executed by the professional, not the platform. Reschedule is out of MVP scope.
2. ~~**Hold start**~~ **Decided** — the hold starts when the booking is created and equals `min(professional's hold setting, time until the receipt deadline)`. A receipt still under review at the deadline escalates to the internal team rather than resolving automatically. See section 7.
3. ~~**Session link**~~ **Decided — one link per session, entered by the professional.** Not a fixed room on their profile. The professional pastes a link for each booking, so one session can run on Zoom and another on Google Meet depending on what the client has. No video-provider integration: it is a plain URL field, validated as `https://`. See section 6 for where it lives and section 7 for when it must be set.
4. **Commission:** does Sakinah take a fee? refere to @commission.md file 
5. ~~**Receipt check**~~ **Decided** — manual review only in the MVP, no automatic amount or date matching. Disputes are arbitrated by the internal team against the snapshotted policy text. (Automatic checks are a later improvement; they need the transfer reference, which the current screens do not collect.)
6. ~~**Professional approval**~~ **Decided** — wholly owned by the internal Sakinah team. No self-service approval, no automated licence checking, no delegation to anyone outside the team. The stated target is **one working day**, shown on the "under review" screen. A rejected applicant may **re-apply freely, with no cooldown and no limit** — a rejection is usually a bad licence scan, not an unsuitable person. The reviewer screen should show how many times an applicant has been rejected before, so a pattern of resubmitting the same bad documents is visible. The rejected account is **kept**, with status `rejected`, so the applicant can re-apply and the count can be shown. [Updated 13 December 2026]
7. ~~**Ratings**~~ **Decided** — one review per completed session. A returning client reviews again each time, never without a session behind it. No review reporting in the MVP; the professional can hide any review from their public page.
8. ~~**Notes sharing**~~ **Decided — read only.** No reply channel.
9. **Data and privacy:** retention of receipts, ID documents and notes; deletion after account deletion; legal consent wording for Egyptian data-protection law.
10. ~~**Support**~~ **Decided** — WhatsApp, with email and phone as alternatives, on the same contact details as the professional-facing section of the landing page. No support form or ticketing in the MVP.
11. ~~**Responsive design**~~ **Decided — non-negotiable.** The MVP is responsive because the client cannot be told which device to arrive on, and most will arrive on a phone. *Proposed specifics, awaiting a yes:* breakpoints at 360 (mobile), 768 (tablet) and 1280 (desktop), with mobile treated as the default layout rather than a fallback. Per-pattern behaviour:
    - Both sidebars collapse to a bottom bar on mobile, not a hamburger drawer; the workspace sections are few enough to fit and a bottom bar is reachable one-handed.
    - The client week strip keeps all seven tiles but shrinks the date and drops the count pill to a dot.
    - The therapist heat month stays as it is — 7 columns of 36px fit inside 360px — but its legend wraps to two lines.
    - The therapist week grid becomes a single-day view on mobile with a day switcher, because seven time-proportional columns are unreadable below 768.
    - Tables (clients, bookings, referral links) become stacked cards on mobile, one card per row, with the status pill at the top.
    - The booking and payment forms become a single column; the side summary card moves above the form, not below, so the price is visible before the fields.
12. ~~**Pricing**~~ **Decided — the professional sets a price per session type**, individual and couple separately, both in their settings. The booking stores the price for the type that was booked, and commission is calculated from that stored amount. The break-even comparison on the billing page therefore uses the professional's actual mix of sessions, not a single price. 13. ~~**Hosting and auth**~~ **Decided** — no restriction on where data may live, so hosting is a free technical choice. Sign-in for the MVP is **email or mobile plus password only**. Google and Facebook sign-in are wanted later, so the auth layer should be chosen and structured so adding a provider is configuration rather than a rewrite, and the account record should not assume a password is the only credential.
14. ~~**Client gender at sign-up**~~ **Closed — not collected.** No client field or client-gender consent/retention rule. Professional gender is a distinct optional, voluntary public field, decided in section 12a; it never changes neutral interface wording.
15. ~~**Translation ownership**~~ **Decided for language behaviour** — professional-authored content is displayed in its authored language as plain text, without automatic translation; the approved trim/clear rules apply to biography/career/custom labels, while policies preserve authored wording and line breaks with existing language fallback. A brand-new visitor sees Arabic and the chosen interface language is remembered (section 15/constitution I). Final interface copy ownership/review and all legal/content approvals remain release gates; no new language-marker pattern is approved here.
16. **Profile photo** [Decided 2027-01-01] — approved as a future feature, not part of the Slice 006 profile editor. It is separate work, scheduled after Slice 006's Phase 1; no upload field, storage or validation rule exists for it yet. See section 4.6.
17. **Directory-listing toggle** [Decided 2027-01-01] — not approved now. The public directory continues to list every approved professional by the existing approval/visibility rules only; no per-professional "show me in the directory" field exists. See section 4.6.
## 12a. The professional's gender — decided

**Shown on the public profile and offered as a directory filter.** Distinct from the client's gender, which is not collected at all: this is a professional's public profile field, displayed voluntarily alongside specialty and years of experience, and in this market a client who wants a female therapist is a common and legitimate preference that often decides whether they book.

Build notes: one optional field on the professional's profile; displayed on the public profile; added to the directory filter beside role and specialty. Optional rather than required, so a professional who would rather not state it is not forced to, and the filter treats "unstated" as not matching either side rather than hiding them from the unfiltered list.

## 13. Suggested feature slices for Spec Kit
Run specify → clarify → plan → tasks → implement once per slice. The numbered list below is the historical suggested sequence, not the repository's current slice numbering or implementation authority.

**Current approved Slice 006 sequence (31 December 2026):** `006-settings-booking-journey` is one feature with two delivery phases: Phase 1 professional profile/Settings editors plus creation-time payment snapshots, then Phase 2 payment/booking journey. This supersedes only the earlier separate-editor-work-package ownership decision; historical 005 spec/tasks/acceptance evidence remains unchanged. Each implementation stage requires its related checks and owner review stop. T027 requires explicit owner acceptance of Phase 1 and authority to proceed before any Phase 2 implementation. Source reconciliation precedes affected code; final policy/copy/privacy/consent/retention/operations and actual six-cell visual approval precede separate release/booking enablement. Booking/consent flags remain false until that separate approval. No source edit grants implementation, production access, deployment or release authority. Billing/ledger, reminders/reviews/favourites/referrals/treatment files and retention/deletion jobs remain outside 006 under approved deferrals; existing cleanup and upcoming-session deletion protections remain. Any legacy-booking inventory needs separate authorisation followed by an owner remediation/activation decision; current payment details cannot become historical evidence.

1. **Foundation:** project setup, design tokens, shared components (buttons, fields, dropdown, calendar, cards, status pills), bilingual setup (English and Arabic, RTL and LTR, language switcher, translation files), responsive layout shell (breakpoints, header, sidebar/drawer navigation), validation helpers.
2. **Therapist availability:** slots, weekly days off, days off and blocks, the rules in section 7.
3. **Discovery and booking:** directory, public profile, slot picker, reservation form, slot hold.
4. **Payment and receipt review:** payment page, receipt upload, therapist review, confirm / reject / expire, status pages, tracking by code.
5. **Accounts:** sign up, sign in, password reset, client profile and settings, delete account, return-to-booking after sign-in.
6. **Therapist onboarding:** application, internal review, status pages.
7. **Therapist workspace:** calendar, clients and client file, professional profile, referral links, settings and policies.
8. **Post-session:** reviews, favorites, reminders and email templates.

## 14. Suggested constitution (`/speckit.constitution`)
- Bilingual: English and Arabic, with correct RTL and LTR layouts. No hard-coded text in components; all copy comes from translation files.
- Gender-neutral copy in both languages. Client gender is never collected; professional gender is optional, voluntary and public under section 12a/constitution 1.0.1. Gender never changes how the interface speaks to anyone.
- Cairo time, EGP, Western digits.
- Use only the design-system tokens and components. Any new visual pattern is added to the design system first.
- All validation rules live in one shared module with messages in both languages.
- A booked session is never deleted, blocked or overwritten by availability changes.
- Client notes, receipts and ID documents are private by default and visible only to the owning therapist (and the internal reviewer for onboarding documents).
- Responsive: every screen works at mobile, tablet and desktop widths, in both RTL and LTR, with no horizontal page scroll.
- Accessibility: labelled fields, keyboard operable, minimum 44px targets, contrast per the design system.
- Every feature ships with tests for its business rules (holds, days off, status changes).

## 15. Technology stack — decided

Solo build with Claude Code, TypeScript experience, managed hosting, servers outside Egypt accepted. Supabase over Firebase because the data is relational (bookings, slots, ledger), double-booking is prevented by a database constraint, and scheduled jobs run in the database.

- App: Next.js (App Router), TypeScript, Tailwind using logical properties (`ms-`, `ps-`) for RTL/LTR. i18n: `next-intl`, Arabic default.
- Database and auth: PostgreSQL on Supabase, Drizzle ORM. Authorisation lives in server code, not Supabase row rules. Auth: Supabase email + password; mobile number is looked up in the profile table to find the email at login.
- Receipts and documents: Supabase Storage, private bucket, short-lived links.
- Scheduled jobs: `pg_cron` (12-hour review deadline, monthly statement, reminder, automatic block).
- Email: Resend. Hosting: Vercel.
- Tests: Vitest for rules (booking, commission), Playwright for flows.
- Constitution additions: money as integer piastres; UTC in the database, display in `Africa/Cairo` by zone name; the ledger is append-only; a confirmed session is never cancelled for the professional's billing status.
- Default language for a new visitor: Arabic. The choice is remembered.
- Statement and reminder day 1 each month; automatic block day 3 if unpaid.
- Open: privacy and retention (lawyer, including data hosted abroad); accountant check on commission income.
