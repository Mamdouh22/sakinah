# Contracts: Public Reads, Reservation and Auth Continuation

All interfaces are server-authorised, locale-aware and return plain allowlisted data with typed bilingual error codes. Routes shown are planned app routes, not a new external REST service. Arabic has unprefixed paths, English `/en`. Query strings carry selection/filter IDs only, never contacts, notes or capability secrets.

## Discovery

- `/professionals`: search name or translated specialty label/code; role, specialty and optional professional-gender filters combine with AND. Locale-aware name ordering (`Intl.Collator(locale)`), stable ID tiebreaker, no fabricated translated name. No favorites-only, price or rating sort. Gender is permitted by constitution v1.0.1; use T006 owner-approved `male`/`female`, optional, empty = not stated.
- `/professionals/[professionalId]`: ID-based canonical profile; optional supplied handle displayed. Read approval's actual application version, public fields and badge boolean from existing rules. Missing bio/career hidden; no reviews produces a small DRAFT neutral line; languages only if authoritative supplied data exists. Never select public licence numbers or application documents. Reviews/career providers do not yet exist, so absent fields remain absent.
- `/professionals/[professionalId]/slots`: bounded Cairo week/date query. Read authoritative professional data and call existing `canShowAvailabilityToClients`; false returns no slots even through altered requests. Reuse 004 `readVisibleOpenSlots`, then shared eligibility/notice/settings rules. Return only selectable open/future slots with ID, UTC start, actual duration, type prices and notice class. Never return closure reasons. Query by date range, not one query per card/slot.
- `/client/new-booking`: existing authenticated shell entry reuses discovery/selection components; no separate rule implementations.

Unknown/hidden professional or mismatched slot gets generic unavailable/not-found response. Access does not rely on layout/UI hiding or RLS policies. Public read DTO explicitly excludes profiles.email/mobile, licence fields, documents, notes and private reasons. No cache is an authority for reservation eligibility.

## Selection and form

`createBookingAttempt({slotId, sessionType, locale})` loads current server terms/settings and returns attempt ID plus display offer and immutable server-issued `offerId`. Server establishes private capability transport; selection creates no booking/hold. Missing settings returns `booking.settingsMissing`, no invented price/policy. Optional fields stay optional.

`readReservationForm(attemptId)` checks capability or session binding, revalidates selection and returns selected professional/time/duration/type price, full professional policy with mandatory refund floor, current consent version/text and actual estimated deadline. Signed-in clients may prefill their own name/email/mobile. Guest matching contacts causes no account lookup/disclosure.

Form fields: name, mobile, email, individual/couple, optional notes <=500, `policyAccepted`, separate `dataProcessingConsent`, optional create-account choice. Reuse name/email/mobile/normalisation validators and extend shared package for type/notes/independent ticks. Both ticks default false and neither substitutes for the other or account terms. New Arabic/English copy remains DRAFT. Production config refuses draft/unapproved privacy terms.

Changing individual/couple requests a fresh server offer with that type's price and clears policy acceptance. Each offer creation/refresh returns a new immutable server-issued `offerId`, bound to this attempt and the complete tuple: professional revision, session type, integer price, exact policy text/language, mandatory floor text/version, consent text/version/language. Store offers as append-only versions on the attempt (data model); never replace a tuple behind an existing ID. Server resolves `acceptedOfferId` under caller authority and compares its complete tuple with current terms, not revision alone. A delayed old request cannot accept a replacement offer even when the professional revision is unchanged. A forged different type with an old offer refuses without a hold. Locale changes preserve selection but refresh the displayed policy offer if fallback/text changes; an accepted different text cannot silently carry across.

`reserve({attemptId, sessionType, contact, notes, policyAccepted, dataProcessingConsent, acceptedOfferId})`:

- identity/professional/state/price/deadlines are server-derived; reject forged identifiers/owner mismatch;
- transaction contract handles current settings/visibility/closures/notice and atomic ownership;
- success returns original booking/reference/actual cutoff and summary destination;
- `booking.termsChanged` returns a newly identified current offer, clears policy acceptance, creates no hold; render new price/full policy and require explicit reacceptance before retry. Changes again repeat the process. Changed consent version similarly requires fresh independent tick;
- `booking.unavailable`, `booking.settingsMissing`, field errors, `booking.replayConflict`, generic access denial or retryable contention are typed outcomes; never expose raw SQL/provider errors;
- duplicate click/reload/lost response reuses attempt and returns same booking with original cutoff; do not generate a new attempt automatically on network failure.

`/reserve/summary/[bookingId]` is the 005 handoff, not guest tracking by code. Authorise initiating guest capability or owning client session on every read. Notes omitted even for booking client. Code alone is never access. No email promise, fixed 24h message, payment upload or fake active 006 link. Current expired/cancelled state is not re-presented as a fresh hold.

## Q5 existing sign-in and optional signup

Selection-before-sign-in uses private continuation context (selection, locale and allowlisted destination). `safeNextPath` integration permits only a specific validated booking bridge; arbitrary external/role-incompatible next URLs remain refused. Return rechecks slot/notice/settings; stale selection is explained, never silently replaced.

Optional create-account happens **after guest booking commits**. Preserve existing password/signup/email-confirmation mechanics, rates/expiry and session rules. Booking-origin signup has a neutral response adapter for existing email/mobile so it cannot reveal account existence. It may offer ordinary sign-in/resend paths without telling whether a contact matched. Do not change ordinary signup's explicit duplicate outcomes outside this booking context without owner decision.

Persist continuation server-side through signup, confirmation, resend and subsequent sign-in, including confirmation in another browser. Existing confirmation token remains account-bound and single-use; confirmation alone establishes no session. Extend existing auth actions/redirect integration to carry opaque context, not raw arbitrary URLs or guest secrets in confirmation links.

Bind the exact continuation to its unique `account_tokens.id` as specified in data-model.md. Extend `src/lib/auth/tokens.ts` with transaction-aware issue/consume helpers: issuance returns exact token ID plus raw mail-only token; successful consumption returns exact token ID and account ID. Existing ordinary callers retain their established outcomes. Serialize token issuance/resend/consumption for an account by locking its existing `profiles` row with `FOR NO KEY UPDATE` (compatible with child FK key-share), then affected `account_tokens` rows in stable ID order, then continuation rows in stable ID order. Token deletion may SET NULL continuation bindings, so no path may hold a continuation lock and then request token locks. Issue replacement, invalidate old tokens and bind the authorised continuation in one transaction; roll all back on failure. Queue the existing confirmation email only after commit. No provider/email call runs inside a booking parent lock or this auth transaction. Resend rebinds only the capability-authorised continuation to the replacement token. Never resolve a return by latest booking/email/account alone. Existing-account sign-in retains the particular capability; a neutral duplicate-signup outcome must not fabricate a token binding. Multiple pending continuations must remain independent.

Confirmation atomically consumes the exact token and records `confirmation_consumed_at` on its exact bound continuation before committing, then calls the auth provider. A provider failure leaves the token used and the guest reservation intact: recover with the existing rate-limited resend and new-token flow using the original continuation capability; never reuse the consumed link. If the provider succeeded but return-context delivery failed, the original capability plus verified sign-in can recover that specific reservation without a token/account-wide lookup. A cross-device receiver gets only the exact context from its successful consumption; an interrupted response does not make the used link valid again. Attachment never acquires token locks: establish token context first, commit, then lock booking parent → optional live slot → booking → continuation and recheck account/binding/state. Concurrent resend/confirm/attach must either observe the committed exact context or refuse/retry without losing or reassigning the guest booking.

`attachGuestBooking(continuation)` requires:

1. authenticated client session with email verified by the auth provider;
2. authority for the particular reservation through its continuation/capability binding;
3. normalised verified email matching that reservation's email;
4. booking still guest-owned or already attached to this same account.

Atomic attachment sets client_account_id and consumes claim; idempotent retry may return same result. Wrong email/role, unrelated booking, already owned by another account, forged context or phone-only match refuse without private detail/account enumeration. No sweeping of other matching guest bookings. Never change status, snapshots, reference or cutoff on attachment. Abandoned/unconfirmed/failed signup leaves guest reservation intact and usable through its existing capability. The existing signup terms tick does not stand in for either reservation tick.

## Server security and presentation

Server checks every read/write; no new RLS policies. Reuse current auth guards and protections. Do not log contacts, notes, secrets or provider diagnostics. Booking notes only returned by an owning-professional-specific future reader. Future confirmed entitlement uses booking access rules, not public visibility.

Use existing tokens/controls, custom dropdown/calendar, labelled independent consent fields and accessible errors. At 360px summary precedes form; seven-day strip keeps all tiles with smaller dates and a dot. All screens support 360/768/1280, keyboard, visible focus, 44px targets, Arabic RTL and English LTR; all UI/error/empty/short-notice/changed-terms copy DRAFT until owner approval.
