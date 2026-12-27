# Contract: Shared Booking Rules and Slice 006 Handoff

## One notice/deadline module

`src/lib/booking/notice.ts` is pure. All functions take UTC instants and configuration; no hidden Date.now/database/UI dependency. Use integer elapsed milliseconds, H = 3,600,000 ms.

`classifyNotice(now, startsAt, acceptsShortNotice)` returns standard when delta > 14H; short_notice when 2H <= delta <= 14H and opted in; otherwise not_bookable. Exactly 2H and 14H are short notice. Past sessions are not bookable. Listing and submission call this same function; submission's now is after lock waits.

`calculateCreationDeadlines(createdAt, startsAt, holdHours, noticeClass)` validates through shared settings rules and returns:

- configured hold expiry = createdAt + holdHours * H;
- standard review deadline = startsAt - 12H, upload cutoff = min(configured expiry, that deadline);
- short-notice upload cutoff = min(configured expiry, startsAt - H); post-upload review fields remain null;
- actual displayed hold interval = upload cutoff - createdAt, never an unconditional 24-hour promise.

`calculateReviewDeadlines(bookingSnapshot, uploadedAt)` returns standard review due/escalation at the stored standard deadline; short-notice due at min(uploadedAt + H, session start), escalation uploadedAt + 30 minutes. Upload must precede the upload cutoff, leaving at least an hour before short-notice session start; due is a boundary by which review must finish, never permission to confirm at/after session start. No live reclassification or settings read changes the original booking class/deadlines.

All refusal codes/messages go through the shared bilingual validation/message system. No forms/actions/repositories recalculate thresholds. Time display/countdown consumes these instants via `time.ts` and IANA Cairo.

## One lifecycle module

`src/lib/booking/lifecycle.ts` evaluates `(booking, slot, event, actorAuthority, now, expectedVersion)` and returns either typed refusal/no-op or a paired booking/slot mutation description. Existing `availability/slots.ts::isProtectedState` remains the authority for availability protection; lifecycle, repository protection and `SlotDetailPanel.tsx` import it, not a second copy. Derive SQL candidate state values from that same shared definition (or query a safe superset). Candidate lookback imports `SLOT_DURATION_MAX` from `validation/limits.ts`; do not hard-code 120 minutes. T025/T027 consolidate the inherited copies and T034 tests delegation/drift. Database constraints and atomic state predicates remain persistence defences. Repositories persist the decision under parent -> slot -> booking locks and compare-and-set ID/version/state. No screen/action/repository contains another transition table.

| Event | Preconditions and paired result | Runtime owner |
|---|---|---|
| reserve | Shared eligibility + accepted current terms/consent, open slot with no active owner -> awaiting/held | 005 |
| receipt upload | Authorised timely upload on awaiting or rejected active booking -> review/held; shared upload/review deadline calculation | 006 |
| reject receipt | Authorised owning professional, review -> rejected/held, reason required by 006 contract; reupload only before cutoff | 006 |
| confirm receipt | Authorised owning professional, review and current active owner, valid per-booking https link -> confirmed/confirmed atomically; 006 handles overdue review through the decided escalation flow, not a newly invented automatic refusal at review deadline | 006 |
| expiry without pending review | awaiting/rejected active owner, cutoff reached, matching version -> expired/open atomically | 006 scheduler |
| deadline while review | review remains review/held; emit escalation requirement, never automatic confirmation/release | 006 |
| cancellation | Explicit authorised cancellation following decided policy, current owner/version -> cancelled/open; no platform refund execution | 006 |
| closure/day-off/block/delete or billing block applied to confirmed | Refuse destructive availability transition; no cancellation, link removal or entitlement change | 004/future billing integration |
| stale expiry/replay | Wrong version, different current owner, confirmed or already terminal state -> refusal/idempotent no-op, no slot change | All callers |

005 builds/test-drives shared lifecycle rules and atomic persistence primitives; it does not expose 006 payment/confirmation/cancellation endpoints or install jobs. Internal escalation/force-confirm and exact cancellation authority remain 006 work; do not invent commission entitlement or auto-confirm. Receipt file/reason validation belongs to existing validation package extended by 006, not a new rule in its screen.

Release is not just `UPDATE slot SET open`: lock, find current active owner, match booking ID + version, evaluate lifecycle, change status and slot in one transaction. A delayed expiry for booking A cannot release slot now owned by booking B. The unique active index and active booking query define current ownership; timestamps alone do not. An open slot after release is selectable only if current shared visibility/closure/notice rules allow it.

## Confirmed-session entitlement

Public new-booking visibility and access to an already-confirmed booking are separate purposes. `booking/access.ts` authorises entitled client/guest and owning professional from booking identity, never current public visibility or billing status. Visibility becoming false cannot redact an authorised confirmed joining link or alter time/status. 005 tests this pure access/lifecycle contract with synthetic confirmed rows and false visibility/billing-event inputs; 006 tests actual joining/status routes, future billing tests its real write integration. This does not claim a billing subsystem exists today.

## Boundary payload

005 returns an authorised summary: internal booking ID, reference, status awaiting, public professional name/type, session type, price in integer piastres, session start/duration, notice class, upload cutoff and accepted terms evidence. No private notes, professional contacts/licence, receipt data or joining URL before confirmation. 006 reads authoritative stored booking, not query-string price/deadline.

005 shows reference and actual cutoff on screen and no booking-created email promise. No working payment page, expiry cron or receipt upload is implied. Combined production release requires real settings, approved privacy/copy, 006 expiry/review/status/tracking and client/professional booking-created notifications including guest reference.
