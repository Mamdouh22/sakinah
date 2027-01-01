# Contract — Professional Settings and public profile

Phase 1, design only. All field rules are defined in [spec FR-001–005/editor matrix](../spec.md) and [data model](../data-model.md); they are not new screen-local validators.

## Interfaces

| Surface / operation | Authority | Input / output |
| --- | --- | --- |
| `/{locale}/pro/profile` read/save | Owning approved professional | Public display name, optional handle/bio/gender, required experience/specialties, ordered career entries, editor version; safe persisted editor DTO and new version on success. |
| `/{locale}/pro/settings` read/save | Owning approved professional | Two prices, policies, hold, short-notice, payment methods, editor version; incomplete draft allowed, malformed nonblank save refused as a whole. |
| `/{locale}/professionals` search/filter | Public visibility rules | Preserve 005 controls/order/combined matching; search custom specialties; selectable specialty list stays Sakinah-owned. No private destinations/licence/contact evidence. |
| `/{locale}/professionals/[professionalId]` and canonical handle resolution | Existing public visibility | Current public editor projection; old handles resolve only to same owner/current visible profile; clearing uses ID route. |
| Existing reserve attempt/form/submission | Existing client/guest attempt authority | Offer keeps current price/policy/floor/consent contract; no payment instructions on form. Successful creation saves valid current methods under lock; Phase 2 opens payment page. |

Public names never overwrite account/application names. Licence requests link to existing support; self-editing evidence/role/approval/badge is refused. Valid owner edits publish immediately without internal review. Unknown/unapproved/non-owning callers cannot save payment/profile data, including internal/admin accounts.

## Save and retry semantics

**B09 review clarification, 2027-01-01:** refuse every InstaPay value containing `/`, with or without `https://` (for example `pay.example/name@instapay` or `name/tag@instapay`), as well as the existing whitespace/invisible/structure rejections. No address extraction, provider alphabet or length cap is added.

1. Authenticate server-side, validate shared bilingual rules, acquire professional parent lock, recheck authority/editor version and reread current values. Compare against current state, never trust submitted owner IDs or role fields.
2. Refuse any malformed nonblank submitted settings value with no partial values/revision. Missing booking prerequisites may save a draft, but profile experience and one-specialty minimum remain required. Persist career/order/specialty edits atomically within the submitted section.
3. Changed prices/policies/hold/opt-in and `booking_terms_revision` update in the same transaction. Payment-only changes do not change acceptance revision or require new policy/data consent. Editor version can change independently. Idempotent no-change save does not advance acceptance revision.
4. Conflict/stale save returns a shared bilingual refresh/review result; field errors identify approved rules. No database/storage internals are returned. An uncertain response can be resolved by a fresh authorised read; replay cannot silently overwrite newer state.
5. Reserve races share the parent lock. If reserve wins, immutable earlier snapshots stand. If changed terms win, preserve inherited redisplay plus fresh separate policy/data acceptance before holding. If only destinations change, create using current valid destinations with no new acceptance. If prerequisites are absent, create neither booking nor hold.
6. Keep database active-slot uniqueness, attempt identity/fingerprint and original booking return on exact reservation replay. Retain whole-transaction reference-collision retry; never continue an aborted transaction or refresh deadlines on replay.

## Acceptance proof

US1.1–44 / US2.1–29 and SC-001/002 are authoritative. Test all field inclusive/invalid boundaries, protected-role attacks, handle historical ownership/concurrent claims, application-rule separation, public search/filter, incomplete versus malformed saves and both lock-order outcomes. Verify unchanged price/policy/consent/destination/deadline snapshots and confirmed link access after all editor changes. No completed proof is claimed by this contract.
