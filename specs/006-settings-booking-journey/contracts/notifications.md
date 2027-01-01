# Contract — Mandatory booking service notifications

Phase 2. Approved B30–B33/D3 matrix is authoritative. All messages below are mandatory service notices, unaffected by optional reminder/payment-update preferences. B34 defers reminders/rating invitations/marketing and other excluded work. Exact bilingual text remains DRAFT for content/legal review.

**Recipients**: client = saved booking email; professional = owning professional's current verified account email at dispatch; internal = configured review inbox. A destination email conveys no booking/receipt/intervention authority. Missing verified/configured destination is a recorded failure/follow-up condition, never a fallback to an unverified address or a reason to change booking state.

| Authoritative event | Client | Professional | Internal | Content boundary |
| --- | --- | --- | --- | --- |
| Booking created | Yes | Yes | — | Reference including guest reference, protected specific booking; no payment/joining claim. |
| Receipt accepted, including new accepted replacement | Yes | Yes | — | Review notice; no receipt bytes/attachments/viewing URLs or confirmation claim. |
| Receipt rejected | Yes | — | — | Announce and link only; no reason in subject/body/preview/URL. |
| Review escalated | Yes | Yes | Yes | Truthful unresolved state and specific-booking link; no new authority. |
| Booking expired | Yes | — | — | Current status and protected booking link. |
| Booking cancelled | Yes | For client/guest cancellation | — | Current status, protected booking link. |
| Refund report/update | Yes | — | — | Distinguish obligation/report/acknowledgement/outcome; no unverified fulfilled claim. |
| Dispute raised/updated/resolved | Yes | For refund disputes | Yes | Protected affected-booking next step/outcome; unresolved evidence stays unresolved. |
| Owning professional confirms | Yes | — | — | Approved per-booking joining link plus protected booking destination. |

Every message points to the specific affected booking via existing authority or guest lookup, never a generic queue or code-only access. No private notes or receipt content/viewing link in any email. Only confirmation includes the approved joining URL. Rejection reason is available solely on the entitled booking page. A forwarded booking URL grants no authority; the approved external joining link in confirmation is the explicit B31 exception to generic protected-booking navigation.

B35 (2027-01-01): a support contact alone is not a dispute event or permission grant. Dispute notices follow the staff-recorded booking/requesting-party/subject/actor/time context, including client refund-report disputes. B36: refund-obligation notices must reflect the server-accepted-receipt prerequisite (including later-rejected receipts); without one, report cancellation/expiry and support routing truthfully. The event/recipient matrix and B16/B17 access limits stay unchanged.

## Durable submission and retry

Write domain event and all required outbox intents in the same transaction as authoritative state/fact changes. Unique event/message/recipient-role identity deduplicates replay. Accepted replacement is a new event; accepted-result retry is not. No worker scans historic rows and invents old booking-created notifications.

Workers take bounded leased claims, resolve permitted destinations, and submit outside booking locks through the shared mail adapter. Preserve stable delivery identity across attempts and record event/submission/outcome instants to assess the two-minute submission target under normal service availability. `after()` may prompt early delivery but a durable scheduled drain handles crashes. Extend/adapt current boolean transport result to safe temporary/permanent/ambiguous outcome classes without logging contacts, payloads or links.

Temporary failure retries use successive delays of 1, 5, 15 and 60 elapsed minutes after each failure. Permanent failure or exhausted sequence marks final failure for internal follow-up; follow-up is a persistent restricted queue/flag, not a guaranteed email through a failed channel. Record ambiguous provider outcomes honestly; stable provider deduplication where supported limits duplicates, but external send/DB acknowledgement cannot promise exactly-once inbox delivery. Expired worker leases permit recovery without creating a second logical event/intent.

Email submission is not inbox delivery. Every failure/retry/final flag leaves booking state, cutoff, hold, clocks, refund facts and joining entitlement unchanged. Booking page is authoritative throughout. Confirmed clients can join through the page even if confirmation email fails; rejected clients can read the authorised page-only reason even if rejection email fails.

## Acceptance

SC-008 and US6.4/9–15: mailbox assertions for every row/recipient, changed client/professional email selection, mandatory preference override, protected specific-booking navigation, redaction in all email fields, <=two-minute normal-service submission observation, temporary retry schedule, exhausted/ambiguous/crash recovery, event replay versus replacement, and zero lifecycle effects from failures. Verify Arabic and English templates, Western digits and approved exact copy before release. No sends or tests occur during Plan.
