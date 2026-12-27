<!-- Sync Impact: 1.0.0 -> 1.0.1 (PATCH), owner-approved 2026-12-27.
Principle I clarifies client versus professional gender to match brief section 12a:
no client gender collection; optional, voluntary public professional gender; neutral copy for everyone.
Affected specs: none need rework. Update the 005 plan's resolved governance gate; no code migration required.
-->
# Sakinah Constitution

## Core Principles

### I. Bilingual and RTL-First
Arabic is the default language and English is fully supported. Every user-facing string MUST
come from the translation files in both languages; no text is hard-coded in components. Copy
MUST be gender-neutral in both languages. A client's gender is never collected; a professional's
gender is an optional, voluntary public profile field as decided in brief section 12a. Gender
never changes how the interface speaks to anyone. Digits are Western in both languages. Layouts are designed RTL first and
mirror correctly in LTR, including arrows, chevrons, sidebars, calendars and steppers; styling
uses logical properties, not left/right. A new visitor sees Arabic, and the chosen language is
remembered.

### II. Responsive on Every Screen
Every screen MUST work at 360, 768 and 1280 pixel widths, in both RTL and LTR, with no
horizontal page scroll. Components MUST work by touch. Narrow-width variants (menus, drawers,
stacked cards, single-day calendar views) are part of the screen's definition of done.

### III. Money, Time and the Ledger
Money is stored as integer piastres and never as floating point. Times are stored in UTC and
displayed in `Africa/Cairo`, resolved by zone name and never by a fixed offset. The billing
ledger is append-only: entries are never edited or deleted, and a correction is a reversing
entry. Balances are always derived by summing the ledger. Prices and rates are snapshotted on
the booking and the entry, so later changes never alter past records.

### IV. Confirmed Sessions Are Protected (NON-NEGOTIABLE)
A client's confirmed session MUST NOT be cancelled, blocked or overwritten because of
availability changes (slots, days off, blocks, weekly days off) or because of the
professional's billing status, including a payment block. A block hides the profile and stops
new slots and bookings only; every confirmed session goes ahead and its session link stays
reachable. A closure that overlaps a held or confirmed session is refused. Rationale: the
client paid and did nothing wrong.

### V. Private by Default, Authorised on the Server
Client notes, receipts and ID documents are private by default. They are visible only to the
owning professional, and, for onboarding documents, the internal reviewer. They are never
public. Authorisation MUST be enforced in server code on every read and write, never by the
client or by UI hiding alone. Stored files live in private storage and are served by
short-lived links.

### VI. One Validation Module
All validation rules live in one shared module used by client and server. Every rule carries
its message in both Arabic and English. No screen, form or endpoint defines its own rule.

### VII. Design-System Only
Interfaces use only design-system tokens and components. Colours, type and spacing MUST come
from tokens and MUST NOT be hard-coded. A new visual pattern is added to the design system
first, then used. Browser-native date, time and select pickers are not used; the design
system's own components are.

### VIII. Accessible
Every field is labelled. Every interaction is keyboard operable. Touch targets are at least
44px. Contrast meets the design system's specification. Focus is visible and `aria-*`
attributes are used correctly.

### IX. Business Rules Are Tested
Every feature ships with automated tests for the business rules it touches: holds, days off,
status changes, commission accrual, the payment notice and the block. A feature is not done
while those tests are absent or failing. Rule logic is kept in code that unit tests can
reach without the UI.

### X. Rules Change at the Source
Business rules are defined in `brief.md` and `commission.md` at the repository root. These
two files are the live rule files and the only exception to the frozen reference material;
`design/`, `design-system/` and `prototype-reference/` are frozen and MUST NOT be edited. A
rule changes in the live rule files first, and code follows. Code MUST NOT silently diverge
from or redefine a rule. A pull request that changes behaviour covered by those documents
MUST cite the change to them.

## Technology and Domain Constraints

- Stack: Next.js (App Router) with TypeScript; Tailwind with logical properties; `next-intl`
  with Arabic default; PostgreSQL on Supabase with Drizzle; Supabase email and password
  auth; Supabase Storage in a private bucket; `pg_cron` for scheduled jobs; Resend for
  email; Vercel for hosting. A change of stack requires an amendment.
- Double-booking is prevented by a database constraint, not application code alone.
- Authorisation lives in server code, not in Supabase row rules.
- Currency is EGP. Payment happens outside the app; the app stores receipts only and never
  holds money.
- Commission accrues only on a booking the professional themselves confirmed. A block for
  non-payment is never permanent and lifts automatically on payment or renewal.
- Tests: Vitest for rules, Playwright for flows.

## Workflow and Quality Gates

- Each feature follows specify, plan, tasks, implement, and reads this constitution at the
  plan stage as a gate.
- Every pull request MUST state how it satisfies Principles I–X, or justify any exception in
  the plan's complexity record.
- CI MUST pass rule tests and flow tests before merge. A visual or layout change MUST be
  checked at 360, 768 and 1280 widths in RTL and LTR.
- Open items in the brief (privacy and retention, accountant check on commission income) are
  resolved outside code and recorded in the brief when decided.

## Governance

This constitution supersedes other practices. An amendment requires a written proposal that
states the change and its reason, the owner's approval, and a migration plan for existing
code and specs affected. Amendments are versioned semantically: MAJOR for removing or
redefining a principle, MINOR for adding a principle or materially expanding guidance, PATCH
for wording clarifications. Principles I–X are non-negotiable and a plan cannot waive them.
Compliance is reviewed at each plan gate and each pull request. Runtime guidance for agents
lives in `CLAUDE.md`.

**Version**: 1.0.1 | **Ratified**: 2026-12-08 | **Last Amended**: 2026-12-27
