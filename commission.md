# Sakinah — Pricing and Billing (therapist plans)

> Replaces the earlier `commission.md`. Drop it at `docs/handoff/commission.md` and reference it from `brief.md`.
> **What Sakinah issues is a statement, not a tax invoice.** Decided 3 December. The document lists the commission lines and the amount owed, and functions as a payment reminder. No tax number on it, no VAT line, no e-invoicing integration. This removes the registration blocker from the *build*: the statement can ship before the company is registered.
> **But the document's format does not change the money's legal character.** Commission received is revenue, and revenue has tax consequences whatever the document is called. Confirm the position with an accountant — I am not one, and this is not tax advice. Note also that a professional who runs a registered clinic may ask for a proper tax invoice in order to deduct the commission as a business expense, so a real invoice may be needed later for a subset of professionals even if the statement covers the rest.
> Updated 3 December 2026 (revised later the same day): two plans (pay-as-you-go at 15%, or 999 EGP/month), plus the therapist acquisition section on the landing page.
> Regulatory points are flagged, not settled. They need a lawyer with Egyptian Central Bank (CBE) practice before Phase 2.

## 1. The constraint

In the current architecture the money never touches Sakinah. The client pays the therapist directly by InstaPay or Vodafone Cash, uploads a receipt image, and the therapist confirms it. Sakinah only stores a picture of a transfer that happened outside the system.

So **Sakinah cannot deduct anything**. Both plans below are therefore billed *to the therapist*, separately from the client's payment. The client's price never changes and the client never sees any of this.

## 2. The two plans

| | Pay as you go | Monthly subscription |
|---|---|---|
| Price | 15% of each confirmed session | 999 EGP per month |
| Fixed cost | None | 999 EGP whether used or not |
| Per-session cost | 15% | None |
| Features | All | All — identical |
| Billed | In arrears, for last month's confirmed sessions | In advance, for the coming month |
| Best for | Starting out, variable volume | Steady, high volume |

Features are deliberately identical. The plan is a pricing choice, not a feature tier. Two feature tiers would double the testing surface and the support load for no clear gain at this stage; keep that option for later if it is ever needed.

### Break-even

A therapist is better off on the subscription once monthly commission would exceed 999 EGP. That point depends on their session price:

| Session price | Sessions per month where subscription wins |
|---|---|
| 200 EGP | 34 |
| 250 EGP | 27 |
| 300 EGP | 23 |
| 400 EGP | 17 |
| 500 EGP | 14 |
| 600 EGP | 12 |

Show this in the therapist's billing page as a live calculation from their own price and last month's session count, with a line such as "based on last month you would have paid X on the other plan". That removes most of the "am I on the wrong plan" support traffic, and it reads as honest rather than as a sales tactic.

New therapists default to **pay as you go**, because it costs them nothing to try and removes the main objection at signup.

## 3. Accrual rules

For pay-as-you-go these map onto the booking statuses already in the brief.

| Booking status | Commission |
|---|---|
| `awaiting` (slot held, not paid) | None |
| `review` (receipt uploaded, unverified) | None |
| `confirmed` (therapist verified the receipt) | **Accrue 15%** |
| `rejected` | None |
| `expired` | None |
| `cancelled` after confirmation | **Reverse** the accrued entry |

For subscription there is no per-session accrual at all. One `subscription_charge` entry is written per billing period.

Rules that follow:

- Accrual is triggered by the therapist's own confirmation, so a therapist is never charged for money they did not receive. State this in the therapist terms; it is the fairness property the whole model rests on.
- Entries are **append-only**. A cancellation writes a *reversal*, never an edit or a delete. Balances are always derived by summing the ledger.
- Commission is calculated from the **session price snapshotted on the booking**, and the **rate is snapshotted on the entry**. A price rise or a promotional rate never changes past entries.
- A session confirmed while the therapist was on pay-as-you-go stays billable even if they switch to subscription afterwards. The plan on the **confirmation date** decides, not the plan today.

## 4. Plan switching

The rules here prevent most billing disputes, so decide them explicitly.

- A switch takes effect at the **start of the next billing period**, never mid-month. No pro-rating in the MVP — pro-rating is where billing bugs live, and the amounts are small.
- Switching from pay-as-you-go to subscription does not cancel commission already accrued this month. That is invoiced as normal at month end.
- Switching from subscription to pay-as-you-go keeps access until the paid period ends, then commission starts accruing.
- A switch is blocked while an invoice is overdue.
- A therapist can switch at most once per billing period, to stop people gaming the break-even point mid-month.

## 5. Data model

**Therapist** gains:
- `billing_plan` — `payg` | `subscription`
- `commission_rate` — decimal, default `0.15`, per-therapist so promotions and negotiated rates are possible
- `subscription_price_minor` — integer piastres, default `99900`
- `plan_effective_from`, `pending_plan`, `pending_plan_effective_from` — for a switch scheduled for next period
- `billing_status` — `active` | `blocked` (set automatically on day 8, lifted on payment or renewal)

**LedgerEntry** (append-only) handles both plans with one table:
- `id`, `therapist_id`, `booking_id` (null for subscription charges)
- `type` — `commission_accrual` | `subscription_charge` | `reversal` | `adjustment` | `waiver`
- `session_amount_minor`, `rate_applied` (both null for subscription charges)
- `amount_minor` — integer piastres, always
- `reverses_entry_id`, `period_start`, `period_end`
- `status` — `accrued` | `invoiced` | `settled`
- `invoice_id`, `created_at`, `created_by`, `note`

One table for both plans is the point: the invoice generator sums entries for a period without caring which plan produced them, and switching plans needs no migration.

**Statement** (the document sent to the professional; a reminder of what is owed, not a tax invoice):
- `id`, `therapist_id`, `period_start`, `period_end`
- `lines` (the entries), `subtotal_minor`, `tax_minor`, `total_minor`
- `status` — `draft` | `issued` | `paid` | `overdue` | `written_off`
- `issued_at`, `due_at`, `paid_at`, `payment_reference`, `receipt_file`

**Money:** every amount is an integer in piastres (1 EGP = 100 piastres). Never floating point. Fix the rounding rule once — recommended half-up to the nearest piastre — in the shared validation module with the other rules.

**One invoice run:** both plans bill on the 1st. A subscriber's invoice carries next month's 999; a pay-as-you-go invoice carries last month's commission lines. One code path, one page, one email template.

## 6. Screens

**Done — landing page** (`Main.dc.html`, canvas version 120). A new `#therapists` section with the value propositions, both plans side by side, the break-even note, and the demo invitation, plus a nav link.

**Demo booking is WhatsApp, decided.** No demo form or lead record is being built. The primary call to action opens WhatsApp with a prefilled message, and the three contact rows are live links:

| Channel | Link |
|---|---|
| WhatsApp demo (primary button) | `https://wa.me/201151116980?text=<prefilled Arabic message>` |
| WhatsApp | `https://wa.me/201151116980` |
| Phone | `tel:+201151116980` |
| Email | `mailto:mamdouhr944@gmail.com` |

The Egyptian number `01151116980` becomes `201151116980` in a `wa.me` link: country code 20, leading zero dropped. Keep these in one config or constants file, not scattered across templates, because they will change when the business gets its own number and domain.

**Done — plan choice after approval** (`therapist-approved-web.dc.html`, canvas 121). The approval screen now explains both plans and states that the professional is on pay as you go, with nothing to pay until they earn. It does not block entry to the workspace. The plan choice deliberately does **not** sit in the signup form: at that point the application has not been reviewed and the applicant may yet be rejected, so asking for a payment decision is premature, and the form already collects ID, licence and certificates.

**Done — professional billing page** (`admin-billing-web.dc.html`, canvas 121). «العمولة والفواتير» in the workspace sidebar. It shows the current plan and its status, confirmed sessions and the amount due this month, the live two-plan comparison computed from the professional's own price and session count, the per-session commission table that makes the accrual rule visible, and the whole switch flow in one side panel driven by state: request, payment details, receipt upload, waiting, rejection with reason and re-upload, active with renewal date and a way back to pay as you go.

**Done — internal confirmation queue** (`admin-subscriptions-web.dc.html`, canvas 121). A separate internal screen, not part of the application review. It carries the queue of subscription receipts awaiting confirmation, the receipt viewer, confirm and reject-with-reason, and a table of all professionals with role, plan, amount due and status.

**Still needed:**

1. **Commission line on each booking row** in the existing bookings screen, for pay-as-you-go professionals only.
2. **Role selection in the application form** — one field, with only `therapist` selectable in the MVP, plus the matching licence label on the review checklist.
3. **Directory filter by role** — built now, showing one option until psychiatrists go live.

## 6b. Who approves what

This distinction prevents a bottleneck that has no safety value.

The internal team approves the **person**: identity, and the licence where one was entered. A professional approved without a verified licence has no verification badge; approval does not depend on it. That is the gate that protects clients and it stays exactly as it is in `admin-applications-web`.

Nobody approves the **plan**. Which pricing a professional chooses is their own commercial decision, and there is no sensible reason to refuse someone who wants to pay 999 EGP a month.

What the internal team does confirm is the **payment**, because the money arrives by InstaPay or Vodafone Cash with no gateway to verify it. That is receipt verification, not subscription approval, and it reuses the state machine the client bookings already use: requested, receipt uploaded, then confirmed or rejected with a reason.

The two jobs live on separate screens on purpose. Application review happens once per professional and needs someone who understands licences; billing confirmation happens monthly and needs someone looking at transfer receipts. They may well be different people.

**The gap period matters.** Between requesting the subscription and the reviewer confirming it, the professional stays on pay as you go and commission keeps accruing normally. The subscription starts at the beginning of the period after confirmation. This is stated on both screens, because leaving it vague is what produces first-month disputes.

A rejection only ever means the receipt was wrong — amount short, image unreadable, duplicate — never that the subscription itself was refused.

## 6c. What the statement is, and the one rule that survives

The MVP document is a **commission statement** for **pay-as-you-go professionals only**: the commission lines for the period, the total owed, how to pay, and a place to upload proof of transfer. It is a reminder, not a legal invoice. Subscribers have no commission, so no statement; their payment is confirmed from the admin subscriptions screen as before. A proper invoice is deferred.

Non-payment means a **block until paid, never a permanent closure**. While blocked, the professional cannot open slots, accept bookings, or use the workspace beyond settling the balance (pay-as-you-go) or renewing (subscription). Paying or renewing lifts the block automatically.

**One rule must survive the block:** a client's confirmed session is never cancelled because the professional has not paid. The client paid and did nothing wrong. So the block hides the profile, stops new slots and new bookings, and shows only the settle/renew screen, while **every already-confirmed session goes ahead** and its session link stays reachable.

## 7. Non-payment ladder

Same block for both plans; it must never punish the client. **Confirmed by Mamdouh.**

- Day 1 of each month: the statement is issued and the payment reminder goes out (email and workspace banner) in one step.
- Day 3, still unpaid: status `blocked` automatically (no manual decision each time). Profile hidden, no new slots or bookings, workspace limited to the settle screen. Confirmed sessions go ahead.
- On payment or renewal: the block lifts automatically. There is no permanent closure in the MVP.
- **In-app notice, alongside the email.** A professional who rarely opens email must still see it. From day 1 until paid, a banner shows on every workspace screen and at the top of the statement screen, stating the amount due, the exact deadline (day 3, with date) and the consequence in one sentence, with a "pay now" button. It cannot be dismissed while unpaid. After the block the same banner stays and changes to "your account is blocked until you pay". Once proof of transfer is uploaded, it changes to "payment received, under review" and the block does not apply while a receipt awaits confirmation. A countdown such as "2 days left" is shown on day 2.
- The grace period is two days. Because it is short, the statement must show the total, how to pay and the upload-proof button on one screen, and the day 1 email must state the day 3 deadline plainly.

For subscribers, access ends at the end of the paid period rather than mid-period, and returns on renewal.

Set a **minimum statement threshold** of around 50 EGP for pay-as-you-go: below it, roll the balance into next month.

The rule that a client's confirmed session is never cancelled because of the professional's billing status belongs in the constitution.

## 8. Regulatory note — read before Phase 2

I am not a lawyer and not a financial advisor, and this is not legal advice. This is background for a conversation with a lawyer who practises in front of the Central Bank of Egypt.

The CBE issued licensing and registration rules for payment system operators and payment service providers in June 2025, with a transition period running into 2026. Collecting funds on behalf of third parties and disbursing them later can constitute a regulated payment activity, and whether a given flow falls inside that perimeter depends on how it is structured.

Both plans here have Sakinah collecting only its own fee for its own service, which is an ordinary commercial receivable rather than money movement on behalf of others. That is the lightest position and part of why it is recommended first. Confirm it anyway. If you later move to splitting the client's payment at a gateway, the regulated activity sits with the licensed provider, which is the point of using one. Collecting the full client payment into your own account and paying therapists out of it is the structure most likely to be treated as a regulated activity, and should not be built without legal advice first.

Separately, confirm with an accountant whether VAT applies to the commission and to the subscription, and how Egypt's mandatory e-invoicing requirements apply to the invoices you issue. A subscription and a commission may be treated differently. Both affect `tax_minor` and the invoice format, so it is cheaper to know before building.

## 9. Questions for `/speckit.clarify`

1. ~~Is 999 introductory, and is the rate locked?~~ **Decided — no lock-in.** The subscription is month to month at whatever the price is that month. If the price rises or falls, everyone pays the new price from their next renewal. No grandfathering, no legacy tiers. This keeps the billing code simple: one current price, not a price per subscriber.
2. ~~Welcome offer~~ **Decided — one benefit per plan, each used once per account.**
   - **Pay as you go:** the first 7 confirmed sessions carry no commission. A lifetime counter on the account, not a monthly one.
   - **Monthly subscription:** the first subscription period starts with 7 free days, counted from the first subscription, not from approval — otherwise a professional who subscribes two months after joining has already lost it.
   
   They are independent counters and do not cancel each other. A professional who uses their 7 free sessions on pay as you go and later subscribes still gets the free week. That reading is both simpler to build — two counters, no interaction logic, versus an either/or that must track which benefit was consumed and lock the other — and more generous. Total acquisition cost is roughly 7 sessions of commission plus one week of subscription per professional, which is small against what an active professional generates.
3. ~~Full price or discounted?~~ **Decided — on the amount the client actually paid.** A referral discount lowers the commission with it. Charging commission on money that never moved is indefensible, and the booking already stores the price snapshot the calculation needs.
4. ~~Therapist cancels a confirmed session~~ **Decided, with a deliberate penalty.** Cancelling with more than 12 hours' notice reverses the commission in full. Cancelling **inside 12 hours of the session keeps the commission charged**, even though the session never happened and the client is refunded in full. That is intentional: a last-minute cancellation costs the professional the commission as well as the refund, which is what discourages it. Implementation: do not write the reversal entry at all for a late cancellation, rather than writing a reversal and then a penalty — same effect, half the ledger rows. *(See the clarification question below — confirm this reading before building.)*
5. ~~Annual plan?~~ **Decided — no.** Monthly only.
6. ~~Registered company?~~ **Answered — not yet, and no longer a build blocker.** Sakinah issues a statement of account rather than a tax invoice, so nothing in the billing slice waits on registration. The tax position of the income itself still needs an accountant; see the note at the top of this file.
7. ~~Where is consent recorded?~~ **Decided** — an accepted-terms timestamp on the professional's record at approval, re-confirmed when the commission rate or the subscription price changes. The professional sees what changed and accepts before the new figure applies.
8. ~~Accrued commission when a professional leaves~~ **Decided** — a final invoice is issued immediately on departure. A balance below the minimum threshold is written off rather than chased.
9a. Does a psychiatrist pay the same 15% and 999 EGP, or different rates? Their session price is typically higher, so a flat 15% yields more per session while the 999 subscription stays the same — which makes the subscription relatively more attractive to them. Decide before psychiatrists go live, not before the MVP ships.
9. ~~Is demo booking self-serve or handled on WhatsApp?~~ **Decided: WhatsApp, handled by a person.** Revisit only if the volume of demo requests outgrows one person.
10. ~~Show prices publicly?~~ **Decided — yes**, as the landing page already does.

## 10. Spec Kit slice

Add to `brief.md` section 13, after slice 4 (payment and receipt review), since it depends on `confirmed` existing:

> **Slice 4b — Plans and billing.** A single append-only ledger carrying both commission accruals and subscription charges; accrual on booking confirmation and reversal on cancellation; plan switching effective next period; one monthly invoice run for both plans; therapist billing page with the break-even comparison; admin adjustments; and the non-payment ladder. Plus the landing page therapist section (already designed, WhatsApp demo). No client-facing screens change.

And add to the constitution:

> Commission accrues only when a therapist confirms a payment they received. The ledger is append-only and every balance is derived from it. The plan in force on the confirmation date decides what is billable. A client's confirmed session is never cancelled because of a therapist's billing status.
