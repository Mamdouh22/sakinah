# Contract — Payment, review, tracking and timed lifecycle

Phase 2 design; extends the [005 lifecycle contract](../../005-discovery-booking/contracts/lifecycle.md) with approved 006 authority/receipt rules. Routes below are planned logical interfaces, not implemented endpoints. Localised pages use existing route groups/layouts; every action rechecks authority on the server.

## Interfaces and authority

| Planned surface / command | Permitted caller | Contract |
| --- | --- | --- |
| `/{locale}/reserve/payment/[bookingId]`, `reserve/status/[bookingId]` | Entitled attempt-capability guest or owned client; scoped lookup authority | Stored authoritative status/session/reference/price/policy/floor/cutoff and immutable methods; no query-string overrides. No joining link before confirmation. |
| `/{locale}/reserve/track` lookup | Guest with normalised reference plus booking email OR phone | Neutral mismatch/pause; code alone insufficient. Five combination failures or 20 origin failures within 15 minutes trigger 15-minute pause, even for correct subsequent matches. No implicit account attachment. |
| `/{locale}/client/history` and specific booking detail | Owning client | Only account-owned bookings, all six statuses; guest attachment remains verified and explicit. |
| `/pro/bookings` and `/pro/bookings/[bookingId]` | Owning professional | Specific booking queue/detail/current receipt review, permitted decisions and refund reporting. |
| `/admin/bookings/[bookingId]` minimal escalation/dispute view | Explicit booking-review grant + internal identity/context | Timeline, permitted findings, attributed interventions/refund outcomes only; no receipt/private-note access or force-confirm. No broader admin workspace added. |
| Receipt stage/finalise POST boundary under `/api/booking-receipts` | Entitled submitting client/guest | Small booking/version/idempotency-bound request; private create-only object upload followed by complete server validation/acceptance. |
| Receipt view-link GET boundary under `/api/booking-receipts/[receiptId]` | Owning professional only | Current receipt, fresh check each issuance; short-lived viewing URL expires after 60 seconds. Uploader/internal staff do not gain read authority. |
| Confirm/reject/cancel/refund commands | Actor matrix below | Booking/version/current receipt and relevant validated fields; saved result or typed refusal, never caller-selected authority/status. |
| Internal processing POST under `/api/internal/process-bookings` | Constrained worker credential, no public/user authority | Bounded candidate/claim processing using shared server lifecycle; never arbitrary state/slot updates from payload. |

Private responses are uncached and explicitly projected. Mutation entry points verify existing request/session/origin protections; direct-upload finalisation does not inherit Action CSRF protection automatically. URLs/opaque IDs identify a resource but grant no booking permission. Forwarded email links lead through normal authority/guest lookup. Availability refusals link each specific protected booking, not merely a generic queue.

## Receipt acceptance and review

Stage an immutable single object bound to upload attempt/booking/authority. Object upload is not acceptance. The server reads actual bytes with a strict bound, validates nonempty readable JPG/PNG/PDF, <=5 MiB (5,242,880 bytes), no corrupt/unsupported/password-protected content. Reject disguised type and multiple files. Existing onboarding's 4 MiB/magic-byte checks cannot substitute for this contract.

After content validation, acquire parent → slot → booking locks and current receipt/version as necessary; recheck authority/current ownership/state and authoritative time. Only awaiting/rejected eligible bookings can accept a new receipt, strictly before the original upload cutoff. Persist accepted receipt/current pointer, review/held state, review timestamps and event/outbox together. Storage failure, interruption, invalid content, wrong owner or completion at/after cutoff produces no review success or current-receipt change.

An exact accepted-result retry may return its saved result/current status after cutoff, but creates no late receipt, reopened state, duplicate event or new clock. A key reused for different content refuses. A previously rejected receipt may be replaced only under the unchanged original cutoff. Ordinary professional review shows current accepted receipt only; prior accepted versions remain private pending approved retention; abandoned objects never appear. No new historical viewer or deletion job is implied.

Reject requires owning professional, current review/receipt/version, trimmed 10–500 plain-text reason. It remains held/rejected; original cutoff is unchanged. Only entitled booking-page viewers see the reason. Reject email omits reason from subject/body/preview/URL. Confirm requires owning professional, current review/held owner/version, valid per-booking HTTPS URL, and completion strictly before saved start. Overdue review alone does not revoke pre-start professional authority. Pair confirmed booking/slot writes; no internal/automatic/attestation confirmation or ledger action.

## Notice, replacement and workers

| Saved class / event | Rule |
| --- | --- |
| New offer >14 elapsed hours | Standard; cutoff min(creation + hold, start −12h), review/escalation fixed at saved start −12h. |
| New offer 2–14h inclusive | Short notice only with opt-in; cutoff min(creation + hold, start −1h). |
| New offer <2h | Refuse new booking; existing confirmed entitlement unaffected. |
| New initial/replacement receipt accepted at A | Short review min(A+60m,start); escalation min(A+30m,start). Standard retains fixed saved deadline. Preserve original class/cutoff/hold and raised escalation. |
| Exact accepted replay | No new acceptance instant/event/clock. |
| Awaiting/rejected at cutoff | Expire/open only matching active owner/version, no pending review. |
| Pending review at cutoff/deadline | review/held; escalate when due, no auto-confirm/release. |
| Review unresolved at start | Prevent confirmation/joining; show unresolved/applicable full-refund obligation; remain held pending authorised resolution. |

Use existing `notice.ts` and shared lifecycle. Session-start cap is defensive and consistent with valid short-notice cutoff; it does not reveal a new timing conflict. Store elapsed UTC instants, display Africa/Cairo by name; countdown zero is display, never a client transition. Worker candidates may be stale: reread under the shared parent/slot/booking protocol, expected ID/version/state/current owner, persist paired result/event atomically. Duplicate/overlapping workers are harmless and cannot release a newer owner or confirmed booking. Preserve previous escalation after replacement.

Proposed one-minute pg_cron/pg_net invocation follows existing authenticated internal-route pattern. Service credentials remain deployment-managed, never in browser payloads, logs or planning files. Bound batch size/leases and record safe outcomes/backlog age. Missed invocation recovers from persisted due records; no business deadline extends. `after()` alone is not a scheduler. No job installation/activation occurs during Plan.

## Cancellation, refund and support authority

| Operation | Authority / boundary |
| --- | --- |
| Ordinary cancel active awaiting/review/rejected/confirmed | Entitled client/guest or owning professional, strictly before start, matching current owner/version. |
| Staff cancel | Explicitly authorised booking-review staff in escalation/dispute context; attribute intervention. Generic admin/support contact grants nothing. |
| Staff post-start resolution | Record authorised resolution/refund outcomes; do not disguise as an ordinary post-start cancellation or infer slot release. |
| Professional/internal cancellation reason | Required trimmed 10–500 characters. |
| Client/guest cancellation reason | Optional, <=500 characters. |
| Refund transfer report | Owning professional reports amount/date/optional reference; no claim of verified transfer. |
| Acknowledge or dispute | Entitled client, separate attributed record. |
| Record support-raised dispute (B35) | Either client/guest or owning professional contacts existing support; only explicitly authorised booking-review staff record booking, requesting party, subject, actor and UTC time. This persisted record supplies B13–B15 dispute context; client refund-report disputes also open it. Support contact alone grants no role; no self-service dispute form. B16/B17 limits remain. |
| Dispute outcome | Explicitly authorised staff, with permitted evidence only. Receipt-dependent insufficient evidence remains unresolved. |

Terminal repeat cancellation refuses/no-ops without a new release. Permitted current cancellation pairs cancelled/open in one transaction and preserves evidence. Reopened availability still uses present eligibility/closure/notice rules. Settings, availability, visibility or billing changes never substitute for explicit cancellation or remove existing confirmed joining access.

Mandatory full-refund floor overrides professional policy for: professional cancellation at any notice; start without confirmed payment; rejected receipt unresolved before the session; Sakinah failure preventing session. Client-caused cancellation uses manually reviewed **saved** policy; no prose parser, invented tiers or refund deadline. Obligation, professional-reported transfer, client acknowledgement/dispute and staff outcome remain distinct. Sakinah never moves the money. Professional cancellation <=12 elapsed hours is late for future billing classification; record facts only, no commission/reversal/penalty/ledger writes.

B36 (2027-01-01) qualifies every refund obligation: the booking must have at least one server-accepted receipt, including a later-rejected one. Otherwise record only cancellation/expiry and send a client claiming payment to existing support; staging, abandoned uploads and claims do not count. Expiry of a rejected booking with accepted receipt history records the mandatory full-refund obligation atomically with expiry. Do not infer that a receipt proves payment or widen B16/B17 authority.

If a saved destination becomes unavailable, paid clients may submit eligible same-booking proof within unchanged cutoff; unpaid clients use another saved method or existing support. Never replace instructions with current Settings, extend cutoff, automatically cancel or resurrect terminal bookings. Lost-reference support is human-only; no self-service recovery or automatic account attachment.

## Verification

US3–US6, SC-003–008 and quickstart V4–V8 govern. Exercise wrong actor/owner/version/receipt; exact cutoff/start; short/standard replacements and retained escalation; storage/DB failures/replays; all cancellation actors/states/reason bounds; post-start outcomes; stale expiry after rebooking; forward-link/lookup pauses; failed mail with authoritative page access; confirmed entitlement under false public/billing visibility. Legal/copy/retention/visual and enablement remain separate gates.
