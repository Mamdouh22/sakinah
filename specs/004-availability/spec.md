# Feature Specification: Professional Availability

**Feature Branch**: `004-availability`

**Created**: 2026-12-22

**Status**: Draft (specify stage only — no clarification session held yet)

**Input**: User description: "Slice 004 — availability. A professional defines weekly availability and exceptions (days off, one-off extra slots); clients will later see slots in Africa/Cairo time with UTC stored; covers what happens to availability for an applicant, a rejected account, or a suspended professional; does not build booking itself but states what the booking slice will rely on."

**Rule sources**: `brief.md` (sections 4.6, 6, 7, 9, 10, 13), `commission.md` (the billing-block pattern in its "Non-payment" section), the constitution v1.0.0 (Principles I–V, VII), `specs/002-accounts-sign-in/spec.md` and `specs/003-professional-onboarding/spec.md` for account-status and suspension conventions, and `design/screens/admin-availability.dc.html`, `admin-availability-slot-web.dc.html`, `admin-availability-share-web.dc.html` for layout, copy reference and state. Where this spec and `brief.md` differ, `brief.md` wins. Gaps are under **Open Questions**; none are decided here — that is `/speckit.clarify`'s job.

**Terms used**: *Slot* is a single bookable time block on one date (`brief.md` section 6: therapist, date, start time, duration, state). *Weekly day off* is a recurring day of the week with no slots (default Friday and Saturday). *Day off / block* is a one-off closure, either a whole day or a time range on one date, with a private reason. *Account status* (applicant, rejected, professional) and *suspended* are the states defined in `specs/002-accounts-sign-in/spec.md` and `specs/003-professional-onboarding/spec.md`; this spec does not redefine them.

## Scope note

This slice builds the **professional's own availability management** (adding slots, weekly days off, one-off days off and blocks) and the data shape that later slices read. It does **not** build the client-facing slot picker, the public profile, or booking itself — those are slice 3 ("Discovery and booking") per `brief.md` section 13. Wherever this spec says a client "sees" a slot, it means the slot becomes eligible to be shown by that later slice, not that this slice ships a client-facing screen.

## Clarifications

### Session 2026-12-22

- Q: Should this slice reuse the `commission.md` billing-block pattern as the default for how availability behaves when a professional is suspended, or treat suspension as a separate, still-undecided trigger? → A: Treat suspension as a separate trigger from billing block; do not reuse the billing-block default and do not build any suspension behaviour in this slice, since no admin action exists yet to produce a suspended professional. Instead, availability visibility to clients must route through one server-side check (a single function/policy) that takes the professional's account status as input, so a later suspension rule can plug in without changing slot data. The suspension rule itself remains **Owner decision required**.
- Q: Is the "share availability" image-export feature in scope for this slice? → A: No — move it out of this slice entirely into a later slice (recorded under Deferred, referencing `brief.md` §4.6). **Owner to confirm the scope change.**
- Q: What should happen to the drafted closure-overlap and add-slot-refused message copy? → A: Keep the drafts as a starting point, each explicitly marked **Draft — pending owner review**. Every Arabic string in the Copy Requiring Owner Review table must be checked against the gender-neutral rule in `brief.md` §10; any that fail are listed below rather than silently fixed.
- Q: Should the stored/displayed timezone be a fixed UTC+02:00 offset or the IANA zone name, and do the acceptance criteria need to cover both an Egyptian summer and winter date? → A: IANA zone name `Africa/Cairo`, never a fixed offset — consistent with Constitution III. Acceptance criteria are extended to explicitly require one case from a period when Egypt observed a summer-time offset and one from a period it did not, not just "any known historical change."
- Q: Is `accepts_short_notice` in scope for this slice? → A: No — confirmed out of scope. It is a per-professional setting under `brief.md` §13 slice 7 ("Therapist workspace: ... settings and policies"), not an availability/slot field, and slice 2's own one-line description in §13 does not mention it.
- Q: Does "availability" in this slice belong to the professional's own workspace, or the platform admin team (slice 003's internal reviewers)? → A: The spec's own reading of `design/screens-index.md` §7 says professional workspace, not platform admin — but this naming/ownership call is **owner to confirm**, not treated as fully settled, since the ambiguity exists only because of a file-naming coincidence ("admin-*.dc.html").

### Interpretation decisions (made during Stage 1 implementation, confirmed by owner's review on 2026-12-23)

Three places where the wording above could be read two ways. They were interpretations made while implementing Stage 1, not decisions the owner made in advance; the owner's review approved them on 2026-12-23, after the fact. They are recorded here so they are documented decisions, not implicit code behaviour; the unit tests in `tests/unit/availability/slots.test.ts`, `closures.test.ts` and `tests/unit/validation/availability-rules.test.ts` pin them.

- The 06:00–22:00 window is **inclusive of 22:00**: a slot may start at exactly 22:00 (FR-003). A start at 22:15 is outside the window.
- A closure whose range **ends at midnight** exactly (00:00 of the next day) counts as covering **one calendar day**, the day it starts on (FR-010). A range that reaches past midnight is refused.
- A slot starting at **the current moment** is **not** treated as "in the past" (FR-004). Only a start strictly before now is refused.

### Owner decisions made during Stage 3 (asked directly, confirmed 2026-12-24)

- **The closure "reason" is free text, not the fixed four-item list shown in the frozen design** (`design/screens/admin-availability-slot-web.dc.html`). The spec only calls for an "optional private reason" (FR-010), so it is an optional text field, at most 200 characters (shared rule `closure-reason`), private to the owning professional (FR-016). **Owner's decision, confirmed 2026-12-24, made via direct question.**
- **A one-off day off or block cannot be added for a day that has already passed** (FR-010). Today is allowed, even for hours already gone. By calendar day, shared rule `closure-date`. It applies to one-off closures only: weekly days off have no date. **Owner's decision, confirmed 2026-12-24.**

### Arabic strings failing the §10 gender-neutral rule — found, then rewritten neutral (still Draft — pending owner review)

The following rows in the Copy Requiring Owner Review table used feminine command forms or a feminine noun for the professional. Each has now been rewritten neutral, per brief.md §10 Decided rule, by converting the feminine second-person command into a nominal/impersonal construction (and, for the one noun case, using the same generic masculine-form professional term the rule itself already treats as unmarked, e.g. «المعالِج»). This is a copy-level fix only: the rows keep their **Draft — pending owner review** status below, unchanged, and still need the owner's sign-off like every other row in the table.

- `availability.page_instructions` — was «اضغطي» (feminine command, "press"); now a nominal construction: «الضغط ... يفتح ...».
- `closures.pick_day_heading` — was «اختاري اليوم» (feminine command, "pick/choose"); now a noun phrase: «اختيار اليوم ...».
- `closures.no_upcoming_empty_state` — was «أضيفي» (feminine command, "add"); now «يمكن إضافة ...».
- `share.page_subtitle` — was «تحمّلينها وتنشرينها» (feminine-conjugated "you download it," "you post it"); now «يمكن تحميلها ونشرها ...».
- `share.show_name_toggle` and `share.caption_template` — was «الأخصائية» (feminine noun for "the professional/specialist"); now «المعالِج», the neutral/generic professional term.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Professional adds and removes available time (Priority: P1)

An approved professional opens their availability page, taps an empty time on the week grid, fills in day, start time and duration, and the slot appears immediately. They can also delete an unbooked slot, or block it (hide it from clients without deleting it, e.g. to hold time without disclosing why).

**Why this priority**: Without this, a professional has no way to offer any time at all; every later slice (discovery, booking) depends on slots existing.

**Independent Test**: As a professional account, add a slot, confirm it appears in the professional's own week view with state `open`; delete it and confirm it disappears; add another and block it, confirm it no longer appears as `open` but still blocks the time.

**Acceptance Scenarios**:

1. **Given** an approved professional with no slot at Tuesday 10:00, **When** they add a 50-minute slot starting 10:00, **Then** a slot is created in state `open` for that date and time, visible on their week view.
2. **Given** an `open` slot with no booking, **When** the professional deletes it, **Then** the slot no longer exists.
3. **Given** an `open` slot with no booking, **When** the professional blocks it, **Then** its state becomes `blocked` and it no longer counts as available, but it is not deleted and can be unblocked later.
4. **Given** a slot in state `held` or `confirmed`, **When** the professional attempts to delete or block it, **Then** the action is refused and they are directed to the booking instead (slot protection; booking lifecycle itself is out of scope here — see Dependencies).
5. **Given** a requested start time outside 06:00–22:00, before the current date/time, not on a 15-minute boundary, overlapping an existing slot, or falling on a day off/block, **When** the professional submits the add-slot form, **Then** the request is refused with a message naming the reason, and (when the reason is a day off or block) a link to manage days off and blocks.
6. **Given** a requested duration outside 30–120 minutes, or one that would make the slot cross midnight, **When** the professional submits the form, **Then** the request is refused with a message naming the reason.

---

### User Story 2 - Professional sets a weekly day off and one-off days off/blocks (Priority: P1)

A professional sets which days of the week they never work (default Friday and Saturday), and separately marks specific one-off closures — a whole day or part of a day — each with a private reason only they can see.

**Why this priority**: Recurring and one-off unavailability is how a professional protects their calendar; it is equally foundational to slot creation and must exist before discovery/booking can be built safely.

**Independent Test**: As a professional, toggle a weekday on/off in the weekly-day-off control and confirm slots can no longer be added on that weekday going forward; add a one-off day off covering a date with no bookings and confirm existing open slots on that date are hidden; remove it and confirm they reappear.

**Acceptance Scenarios**:

1. **Given** no weekly day off set, **When** the professional marks Friday and Saturday as weekly days off, **Then** no slot can be added on any future Friday or Saturday, and the default is otherwise unchanged until they change it.
2. **Given** a date range with only `open` slots, **When** the professional creates a whole-day or partial-day closure over it, **Then** every `open` slot in that range stops appearing as available to clients, the closure is listed as upcoming, and removing the closure brings those slots back as `open`.
3. **Given** a date range that includes a `held` or `confirmed` slot, **When** the professional attempts to create a closure covering it, **Then** the closure is refused with a message and a link to the bookings affected.
4. **Given** a professional edits their weekly day off to add a day, **When** that day already has a `held` or `confirmed` booking on a future occurrence, **Then** the change is refused for that occurrence (the booking is protected; see Constitution IV) and the professional is told why.
5. **Given** a closure reason field, **When** any other person (client, another professional) would otherwise be able to see it, **Then** the reason is never shown to anyone but the owning professional — it is private, same protection level as client notes (Constitution V).

---

### User Story 3 - Times display correctly for Africa/Cairo regardless of clock changes (Priority: P2)

Every slot, day off, and block is stored as an absolute instant (UTC) and displayed to the professional converted to `Africa/Cairo` local time, resolved by time zone name rather than a fixed offset, so that if Egypt's observed offset ever changes again, past and future records stay correct without a data migration.

**Why this priority**: Gets the timezone handling right once, foundationally, rather than per-slice; wrong handling here corrupts every slot, booking and reminder built on top of it in later slices.

**Independent Test**: Create a slot for a given Cairo wall-clock date/time; confirm the stored value round-trips to the same wall-clock date/time when read back and formatted in `Africa/Cairo`, independent of the server process's own local timezone setting.

**Acceptance Scenarios**:

1. **Given** a professional enters a slot for "Tuesday, 10:00", **When** it is stored, **Then** it is stored as a UTC instant equivalent to 10:00 in the `Africa/Cairo` zone on that date, not as a fixed `+02:00`/`+03:00` offset baked into the value.
2. **Given** a stored slot, **When** it is displayed anywhere (professional's own view; later, client-facing views), **Then** the displayed wall-clock time is computed by converting the stored UTC instant using the `Africa/Cairo` zone at render time.
3. **Given** Egypt's observed UTC offset changes again in the future (as it has before), **When** existing stored slots are displayed after that change, **Then** their displayed wall-clock time is unaffected for dates before the change and is correctly computed for dates after it, with no code change and no backfill required, because the zone name — not a stored offset — drives the conversion.
4. **Given** two slots are created for the same wall-clock time (e.g. 10:00) on a date while Egypt observed a summer-time offset and on a date while it did not, **When** both are stored and then displayed in `Africa/Cairo`, **Then** both display back as 10:00 local time, proving the conversion is resolved by the `Africa/Cairo` IANA zone name at render time and not by a UTC+02:00/+03:00 offset captured at creation time.

---

### User Story 4 - Availability reflects account status (Priority: P2)

An applicant or a rejected applicant cannot create or expose availability the way an approved professional can. Whether, and how, a *suspended* professional is restricted is not decided in this slice (Open Question 1 — Owner decision required); what this slice does guarantee is that client-facing availability visibility is decided by one server-side check that takes account status as input, so that rule can be added later without touching slot data.

**Why this priority**: Prevents an unapproved or disabled account from appearing bookable, which would break the onboarding gate built in slice 003 and the billing-block protection described in `commission.md`.

**Independent Test**: Attempt to reach the availability pages as an applicant account and as a rejected account; confirm both are blocked server-side and redirected to their existing status page (slice 003 behaviour, unchanged). For suspension, see Open Question 1 — no admin action exists yet to produce a suspended professional to test against.

**Acceptance Scenarios**:

1. **Given** an account with status `applicant` or `rejected`, **When** it requests any availability page or action (add slot, set day off, etc.), **Then** the server refuses the action and the account sees its existing status page (slice 003), never an availability screen.
2. **Given** a client-facing slice later queries which slots are open for booking, **When** it asks whether a given professional's slots may be shown, **Then** it calls the single server-side availability-visibility check (FR-020) with that professional's account status, rather than re-implementing its own status logic — so a future suspension rule change only has to change that one check.

---

### Edge Cases

- Adding a slot that would exactly abut (not overlap) an existing slot (back-to-back, no gap) — allowed; the brief defines no minimum buffer (see Assumptions).
- A weekly day off is toggled on for a day that currently has only `open` slots in the future (no bookings) — those future `open` slots on that weekday are hidden going forward the same as any other day-off closure.
- A one-off day off is created that exactly matches an existing weekly day off — allowed but redundant; no error, since it changes nothing observable.
- A duration of 50 minutes (the design's own default) starting at 21:30 would end at 22:20, past the 22:00 start-time ceiling — allowed, because the 06:00–22:00 rule bounds the *start* time only, and the slot does not cross midnight.
- Two closures (a block and a weekly day off) cover the same date — removing one leaves the other in effect; the slot stays hidden until both are gone.
- The 7-day unconfirmed-account cleanup (slice 002/003) removes an applicant before they ever reach this slice's screens — no availability data can exist for an account that was never approved, so there is nothing to clean up here.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST let an account with status `professional` create a slot by specifying date, start time and duration. (Whether a *suspended* professional may still do this is Open Question 1 — Owner decision required; not implemented in this slice.)
- **FR-002**: The system MUST reject a slot whose duration is outside 30–120 minutes.
- **FR-003**: The system MUST reject a slot whose start time is not on a 15-minute boundary, or falls outside 06:00–22:00 local (`Africa/Cairo`) time.
- **FR-004**: The system MUST reject a slot that is in the past, that overlaps any existing slot for that professional, or that falls (even partly) on a weekly day off or an active day off/block.
- **FR-005**: The system MUST reject a slot whose end time (start + duration) would cross midnight.
- **FR-006**: The system MUST let the professional delete or block an `open` slot, and unblock a `blocked` slot back to `open`.
- **FR-007**: The system MUST refuse to delete, block, or otherwise remove a slot in state `held` or `confirmed`, and MUST tell the professional to act on the booking instead.
- **FR-008**: The system MUST let the professional set a weekly day off, a set of weekdays with no slots and no new slots obtainable, defaulting to Friday and Saturday for a newly approved professional.
- **FR-009**: The system MUST refuse a change to the weekly day off (adding a day) that would cover a future `held` or `confirmed` slot.
- **FR-010**: The system MUST let the professional create a one-off day off or block, covering either a whole date or a start–end time range on one date, with a private, optional reason.
- **FR-011**: The system MUST refuse to create a day off/block that overlaps a `held` or `confirmed` slot, and MUST point the professional to the affected booking(s).
- **FR-012**: The system MUST hide every `open` slot inside an active closure (weekly day off, one-off day off, or block) from anything that lists available slots, and MUST restore them when the closure is removed, without altering the underlying slot records.
- **FR-013**: The system MUST never delete, cancel or overwrite a `held` or `confirmed` slot or its booking as a side effect of any availability change (Constitution IV).
- **FR-014**: The system MUST store every slot's and closure's date/time as a UTC instant and MUST display it converted to `Africa/Cairo` by time zone name, never by a fixed numeric offset (Constitution III).
- **FR-015**: The system MUST refuse any availability action for an account whose status is `applicant` or `rejected`, enforced in server code (not client-side hiding), consistent with slice 003's existing access guards.
- **FR-016**: The system MUST keep a day off/block's reason private to the owning professional; it MUST NOT be shown to any client, to another professional, or in any shared/exported view (including the share-availability feature, if in scope — see Open Question 2).
- **FR-017**: The system MUST NOT require any minimum gap (buffer) between two adjacent slots beyond the no-overlap rule in FR-004 (see Assumptions).
- **FR-018**: The system MUST present a quick-navigation calendar view (heat indicator of slot density and day-off/blocked days) to help the professional jump to a date, as a convenience, not a business rule.
- **FR-019**: The system MUST expose each slot's state (`open`, `held`, `confirmed`, `blocked`) and identity so that a later slice can read and act on it without redefining the state machine (see Dependencies and follow-ups).
- **FR-020**: The system MUST decide whether a professional's availability may be shown to clients through one server-side check (a single function or policy) that takes the professional's account status as its input, rather than scattering status checks across callers. This slice implements that check for `applicant`/`rejected`/`professional` only; a later suspension rule (Open Question 1) MUST be addable by changing this one check, without changing slot data or its shape.

### Key Entities

- **Slot**: professional, date, start time, duration (minutes), state (`open` | `held` | `confirmed` | `blocked`). Stored as a UTC instant; displayed in `Africa/Cairo`. Defined in `brief.md` section 6; this slice creates, deletes, blocks and unblocks it in state `open` only — the `held`/`confirmed` transitions belong to the booking slice.
- **Weekly day off**: professional, set of weekdays (default Friday, Saturday). Recurring; no date of its own.
- **Day off / block**: professional, date, whole-day or start–end time range, private reason (optional). One-off, tied to a specific date.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A professional can create a valid slot in under 10 seconds of interaction (tap empty time, fill form, submit) with no page reload.
- **SC-002**: 100% of slot-add attempts that violate a stated rule (duration, start time, overlap, past date, closure, midnight-crossing) are refused with a message that names the specific reason, in testing.
- **SC-003**: 100% of attempts to delete, block, or close over a `held`/`confirmed` slot are refused and linked to the affected booking, in testing.
- **SC-004**: 100% of stored slot/closure times, when displayed, match the wall-clock `Africa/Cairo` time the professional originally entered, in testing across at least one date from a period when Egypt observed a summer-time offset and one from a period it did not (verifies `Africa/Cairo` zone-name conversion, not a hard-coded offset).
- **SC-005**: 100% of availability actions attempted by an `applicant` or `rejected` account are refused server-side, in testing (zero reliance on hiding the UI alone).
- **SC-006**: Removing a closure (weekly day off or one-off) restores 100% of the `open` slots it had hidden, unchanged, in testing.

## Assumptions

- No minimum buffer/gap between adjacent slots is required. `brief.md` section 6/7 defines only a no-overlap rule and a 15-minute step for start times; the design's add-slot form has no buffer field. **Recommendation if this changes**: add a per-professional buffer setting later as a non-breaking addition, not a retrofit of existing data.
- The `accepts_short_notice` toggle (brief section 7) is **not** built in this slice. `brief.md` section 13 places "settings and policies" in slice 7 ("Therapist workspace"), and `accepts_short_notice` is a per-professional setting, not an availability/slot field, so it follows that placement. The booking slice will need to read it once it exists; this slice does not block on it because the flag only affects which already-open slots are *offered*, not how they are created.
- Editing an existing `open` slot's time or duration is not offered; the design (`admin-availability.dc.html`) only shows delete and block actions on a selected slot. To change a slot's time, the professional deletes and re-adds it. **Recommendation if this changes**: add an edit action later; it does not affect the data model.
- No internal-admin screen for availability is built in this slice. `brief.md` does not describe an admin-facing availability view, and the three relevant design screens (`admin-availability*.dc.html`) read as professional-workspace screens — the design's "Admin" file-name prefix appears to mean the professional's own panel, per `design/screens-index.md` section 7, "Therapist Workspace," not the platform admin used in slice 003's application review. **This reading is Owner to confirm**, since the ambiguity exists only because of that file-naming coincidence and has not been confirmed by the owner directly.
- There is no maximum horizon for how far in advance a professional may add a slot. `brief.md` is silent on a booking horizon; nothing in sections 6/7 suggests a cap, so none is assumed. **Recommendation if this changes**: add a configurable horizon later without needing to invalidate already-created slots.
- Egypt has changed its daylight-saving policy more than once in recent years (it went without it for some years, with a short-lived 2014 summer-time period that paused for Ramadan). **Since 2023 it is in force again by law and ongoing**: Egypt moves to UTC+3 every year from the last Friday of April to the last Thursday of October (including 2026) and is at UTC+2 for the rest of the year. It is **not** fixed at UTC+2. Owner-confirmed 2026-12-24 from outside sources; this replaces an earlier wrong statement that said it was cancelled in 2023 and fixed at UTC+2 since. This means the app will meet a real UTC+2/+3 change every year (the next one is around April 2027), in live data and not only in test fixtures. The constitution (Principle III) already requires zone-name resolution rather than a fixed offset for exactly this reason; this slice follows that rule and assumes no code-level DST handling is needed beyond using the IANA `Africa/Cairo` zone consistently.

## Dependencies and follow-ups

- **Depends on** `specs/002-accounts-sign-in` (account roles, session/access guards) and `specs/003-professional-onboarding` (account statuses `applicant`/`rejected`/`professional`, and the still-undefined `suspended` state — see Open Question 1 there, carried into this spec's Open Question 1).
- **The booking slice (slice 3, "Discovery and booking") will rely on**: a slot's stable identity (so a hold/confirm can reference it), its `open`/`held`/`confirmed`/`blocked` state (so it can transition slots and the UI can reflect that transition), the no-overlap and no-double-booking guarantee this slice establishes (reinforced, per the constitution, by a database constraint — not application code alone — added when booking is built), and the closure/weekly-day-off hiding rule so a hidden slot is never offered. This slice does not implement any of the `held`/`confirmed` transitions themselves.
- **The billing/suspension slice** (not yet scheduled) will need to define what "suspended" means for availability (Open Question 1); this slice's FR-001 and User Story 4 are written to be extended, not rewritten, once that is decided.

## Out of Scope

- The client-facing slot picker, public profile, and booking itself (slice 3).
- The `accepts_short_notice` setting and all other professional settings (slice 7).
- Any admin action that suspends a professional or revokes a licence (open since `specs/003-professional-onboarding`, Open Question 1 there).
- The "share availability" image-export feature shown in `design/screens/admin-availability-share-web.dc.html` — see Open Question 2.
- The full calendar (week view, heat-month view of confirmed/pending/open sessions) shown in `design/screens/admin-calendar.dc.html` — that is a separate "Calendar" item in `brief.md` section 4.6, distinct from the small heat-month date-picker widget this slice's FR-018 includes for navigation only.

## Copy Requiring Owner Review

No official English or neutral-Arabic wording exists yet for this slice. The list below names every user-facing string this slice introduces, in the sense this spec requires, sourced only from the frozen design screens for *meaning* (not for exact wording, per `CLAUDE.md`). **Every row needs the owner's review before translation-file entry.** The Arabic column quotes the design's current wording as a starting point, except for the rows listed under Clarifications above (`availability.page_instructions`, `closures.pick_day_heading`, `closures.no_upcoming_empty_state`, `share.page_subtitle`, `share.show_name_toggle`, `share.caption_template`), where the design's feminine-command wording has already been rewritten neutral per `brief.md` section 10; every row, rewritten or not, is still **Draft — pending owner review** and none of it is final.

| Key (suggested) | Arabic (design reference — needs neutral rewrite) | English (drafted — needs owner review) |
|---|---|---|
| availability.nav_label | أوقات العمل | Availability |
| availability.page_title | أوقات العمل | Availability |
| availability.page_instructions | الضغط على وقت فارغ يفتح نموذج تعبئته، والضغط على موعد قائم يتيح حذفه أو حظره. أي تغيير يظهر فوراً في التقويم وصفحة الحجز. | Tap an empty time to fill in the form, or an existing time to delete or block it. Any change shows immediately in the calendar and the booking page. |
| availability.days_off_button | الإجازات والحظر | Days off and blocks |
| availability.view_calendar_button | عرض في التقويم | View in calendar |
| availability.selected_time_heading | الموعد المحدد | Selected time |
| availability.close_button | إغلاق | Close |
| availability.block_action | حظر هذا الوقت | Block this time |
| availability.delete_action | حذف الموعد | Delete appointment |
| availability.unblock_action | إلغاء الحظر وإتاحته | Unblock and make available |
| availability.manage_closures_link | إدارة الإجازات والحظر | Manage days off and blocks |
| availability.open_booking_link | فتح الحجز | Open booking |
| availability.add_slot_heading | إضافة موعد متاح | Add available time |
| availability.add_slot_submit | إضافة الموعد | Add appointment |
| availability.add_slot_closed_day_error | (dynamic; names the closure) | (message naming the reason) + link "Open days off and blocks" |
| availability.calendar_heading | التقويم | Calendar |
| availability.legend_1_2 | ١–٢ | 1–2 |
| availability.legend_3_4 | ٣–٤ | 3–4 |
| availability.legend_5_plus | ٥ أو أكثر | 5 or more |
| availability.legend_none | بدون مواعيد | No appointments |
| availability.legend_day_off | إجازة | Day off |
| availability.week_summary_heading | ملخص الأسبوع | Week summary |
| availability.closures_card_heading | الإجازات والحظر | Days off and blocks |
| availability.weekly_day_off_label | إجازة أسبوعية: {days} | Weekly day off: {days} |
| availability.no_closures_empty_state | لا توجد إجازات أو أوقات محظورة قادمة. | No upcoming days off or blocked times. |
| availability.add_closure_button | إضافة إجازة أو حظر | Add a day off or block |
| closures.page_heading | الإجازات والحظر | Days off and blocks |
| closures.back_link | العودة إلى أوقات العمل | Back to availability |
| closures.weekly_section_heading | الإجازة الأسبوعية | Weekly day off |
| closures.weekly_section_help | أيام تتكرر كل أسبوع. لا تظهر لها مواعيد، ولا يمكن إضافة مواعيد فيها. | Days that repeat every week. No appointments show, and none can be added on them. |
| closures.weekday_group_aria_label | أيام الإجازة الأسبوعية | Weekly day-off days |
| closures.pick_day_heading | اختيار اليوم من التقويم | Pick the day from the calendar |
| closures.upcoming_heading | الإجازات والحظر القادمة | Upcoming days off and blocks |
| closures.no_upcoming_empty_state | لا توجد إجازات أو أوقات محظورة قادمة. يمكن إضافة واحدة من النموذج. | No upcoming days off or blocked times. Add one from the form. |
| closures.removal_note | عند إزالة إجازة أو حظر تعود مواعيدها المتاحة للظهور في صفحة الحجز. | Removing a day off or block brings its available times back to the booking page. |
| closures.add_heading | إضافة إجازة أو حظر | Add a day off or block |
| closures.type_whole_day_tab | يوم كامل | Whole day |
| closures.type_part_day_tab | فترة من اليوم | Part of a day |
| closures.booked_overlap_warning | (dynamic; names count and links to bookings) | (count) confirmed or pending session(s) fall in this range. Open bookings |
| share.page_heading | مشاركة المواعيد المتاحة | Share available times *(only if Open Question 2 keeps this in scope)* |
| share.page_subtitle | صورة جاهزة بمواعيدك المتاحة، يمكن تحميلها ونشرها على أي منصة. تتحدّث من جدولك تلقائياً. | A ready-made image of your available times — download and post it anywhere. It updates automatically from your schedule. |
| share.format_story | ستوري 9:16 | Story 9:16 |
| share.format_post | منشور 1:1 | Post 1:1 |
| share.period_this_week | المتبقي من هذا الأسبوع | Rest of this week |
| share.period_next_week | الأسبوع القادم | Next week |
| share.show_name_toggle | اسم المعالِج | Professional's name |
| share.show_mode_toggle | نوع الجلسة والمدة | Session type and duration |
| share.show_link_toggle | رابط الحجز | Booking link |
| share.never_shows_booked_note | الأوقات المحجوزة لا تظهر أبداً، والمتاح فقط يُعرض. | Booked times never show — only available ones are shown. |
| share.download_button | تحميل الصورة (PNG) | Download image (PNG) |
| share.copy_link_button | نسخ رابط الحجز | Copy booking link |
| share.share_button | مشاركة | Share |
| share.social_instagram | إنستجرام ستوري | Instagram Story |
| share.social_whatsapp | واتساب | WhatsApp |
| share.social_facebook | فيسبوك | Facebook |
| share.social_linkedin | لينكدإن | LinkedIn |
| share.caption_template | المواعيد المتاحة هذا الأسبوع مع [اسم المعالِج] 🌿 | Available times this week with [professional's name] 🌿 |

## Test Plan (to run only at the implementation stage, not in this specify stage)

**Unit** (business rules, no UI):
- Slot creation accepts a valid date/start/duration and rejects each invalid case in FR-002 through FR-005 individually.
- Overlap detection: adjacent slots with zero gap are accepted; any overlapping pair is rejected.
- Weekly-day-off change is rejected when it would cover a future `held`/`confirmed` slot; accepted otherwise.
- Day off/block creation is rejected when it overlaps a `held`/`confirmed` slot; accepted otherwise, and hides/restores `open` slots correctly on create/remove.
- Deleting/blocking a `held`/`confirmed` slot is rejected; deleting/blocking/unblocking an `open`/`blocked` slot succeeds.
- UTC storage and `Africa/Cairo` display round-trip correctly for a date in a period Egypt observed a summer-time offset and a date in a period it did not.
- Server-side access guard rejects every availability action for `applicant` and `rejected` accounts.

**Chrome e2e** (`--project=chromium`, this slice's flows only):
- Professional adds a slot via the week grid and sees it appear without reload.
- Professional deletes an `open` slot and sees it disappear.
- Professional blocks then unblocks a slot.
- Professional sets a weekly day off and confirms the add-slot form refuses that weekday with a link to manage days off/blocks.
- Professional creates a one-off day off covering only `open` slots, confirms they disappear from the week view, removes the closure, confirms they return.
- Professional attempts a closure overlapping a `held`/`confirmed` slot and sees the refusal with a bookings link.
- Applicant and rejected accounts attempting to open any availability URL directly are redirected to their status page.

## Open Questions

1. **What does "suspended" mean for a professional's availability, and who can set it?** `specs/003-professional-onboarding` left the admin action that suspends a professional, and what a suspended professional can still do, as its own Open Question 1 — it only defined that a suspension removes the verification badge. **Owner decision required.**
   **Decided for this slice (not the suspension rule itself)**: suspension is a separate trigger from the `commission.md` billing block, not the same thing, and no suspension behaviour is implemented here because no admin action exists yet to produce a suspended professional to test against. Instead, this slice adds FR-020: one server-side check that decides client-facing availability visibility from the professional's account status, so the suspension rule can plug into that single check later without changing slot data.
   **Still open**: the suspension rule itself (what it restricts, who can set it) remains the owner's decision, to be made once slice 003's own Open Question 1 is resolved.

2. **Is the "share availability" image-export feature (`admin-availability-share-web.dc.html`) in scope for this slice?** `brief.md` section 4.6 lists "share availability" under the same bullet as slots and blocks, but section 13's one-line description of slice 2 ("slots, weekly days off, days off and blocks, the rules in section 7") does not mention sharing, and it is a presentational/marketing feature rather than a scheduling rule.
   **Decided**: move it out of this slice entirely; see "Deferred" below. **Owner to confirm the scope change.**
   **Why**: it has no dependency on booking correctness, so deferring it does not block slice 3, and it avoids scope creep in a slice whose core job is getting the slot/closure rules right.

## Deferred

- **Share-availability image export** (`design/screens/admin-availability-share-web.dc.html`, `brief.md` §4.6) is moved out of this slice to a later slice (candidate: bundled with the referral-links/profile work in slice 7, or its own post-MVP slice). The `share.*` rows in the Copy Requiring Owner Review table below are retained only as a reference for whichever slice picks this up; they are not built here. **Owner to confirm the scope change.**

3. **What exact wording should the "closure overlaps a booking" warning and the "add-slot refused by closure" error use?** The design screens bind these to dynamic variables (`{{impactBooked}}`, `{{formErr}}`) whose literal text is not present as static markup, so no reference wording exists at all, neutral or otherwise.
   **Decided**: keep the drafted wording in the Copy Requiring Owner Review table below as a starting point only. Every row in that table, not only these two, is **Draft — pending owner review**; none of it is final, and the Arabic column in particular still needs the gender-neutral rewrite flagged under Clarifications above before it can be used.
   **Why**: the brief's own validation section (8) requires every message to say what to fix, in both languages, so a placeholder would fail that bar; drafting a concrete option now gives the owner something to react to instead of an empty field.

## Contradictions and conflicts noticed

- None found between `brief.md` and slices 001–003 that affect this slice. One terminology note, not a contradiction: `brief.md` section 6 calls the professional-facing screens "Admin" in file names (`admin-availability.dc.html` etc.), while slice 003 uses "admin"/"internal reviewer" to mean the platform's internal review team. `design/screens-index.md` resolves this by grouping the "admin-*" availability screens under its own "Therapist Workspace" section, confirming they belong to the professional, not the platform admin — this spec follows that resolution and names them "professional workspace" throughout to avoid repeating the ambiguous label.

## Slice 004 close-out summary (2026-12-24)

### What was built

- Professionals (account status `professional`) add, view and delete slots by date, start time and duration, with the window, 15-minute step, duration, overlap and past-time rules from this spec.
- Weekly days off (default Friday and Saturday) and one-off days off / part-day blocks, with private reasons and protection of `held` and `confirmed` slots.
- All times stored in UTC and shown in Africa/Cairo, including the 25-hour and 23-hour daylight-saving days.
- One server-side visibility check (FR-020) that decides from account status whether a professional's availability may be shown to clients. Applicant and rejected accounts are redirected to their status page.
- Arabic and English copy and Chrome e2e coverage, including keyboard-only use at 360 px.

### Out of scope and carried forward (all still owner decisions)

- **Suspension rule:** what a suspended professional can do and who can set it (Open Question 1; also open since slice 003). Only the FR-020 hook exists, so the rule can plug in later.
- **Share-availability image export:** moved out of this slice (see Deferred). The owner has not yet confirmed the scope change.
- **Admin naming:** the design files call these screens "admin"; this slice treats them as the professional workspace. The owner has not yet confirmed that.
- All copy in the Copy Requiring Owner Review table is still a draft pending owner review, and the Arabic still needs the gender-neutral pass.

### Backlog (see `research.md`)

| Item | Status |
|---|---|
| B-01 | Informational, kept. The midnight-crossing check cannot trigger today but stays in case the limits change. |
| B-02 | Open. Race between the protection checks and a booking. For the booking slice. |
| B-03 | Resolved (test-only fix). |
| B-04 | Resolved (rendering fix `16dbe4c`). |
| B-05 | Open, cosmetic. Day dropdown opens on Sunday, not the selected day. |
| B-06 | Open, owner-deferred 2026-12-27. Slot creation can race a new closure/day off; distinct from B-02 and outside 005. See research.md. |
