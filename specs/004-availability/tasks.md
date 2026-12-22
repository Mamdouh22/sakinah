---

description: "Task list for the availability slice (004)"
---

# Tasks: Professional Availability

**Input**: Design documents from `/specs/004-availability/` (spec.md, plan.md, data-model.md, research.md,
quickstart.md, contracts/server-actions.md, contracts/visibility-check.md)

**Tests**: Included per CLAUDE.md and the spec's own Test Plan — Vitest unit tests and Chromium-only Playwright e2e,
targeted to each stage. The full `npm run check` runs once, as its own final task (T057).

**Organization**: Six stages, matching plan.md's own "Stages" table exactly. Each stage is independently committable
and reviewable. **Stop after each stage for the owner's review before starting the next.** Stages 2–5 map to the
spec's User Stories 1–4.

## Format: `[ID] [P?] [Story?] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task in the same stage)
- **[US1]/[US2]/[US3]/[US4]**: Which spec user story this task belongs to. Stage 1 (Data and rules) and Stage 6
  (Finish) carry no story label — they are foundational and cross-cutting, per the template's own convention.

## Path Conventions

Single Next.js project at the repository root, as slices 001–003 (plan.md "Structure Decision").

---

## Phase 1: Data and Rules (Stage 1)

**Purpose**: Migrations, schema, the pure rule/visibility modules, and PGlite repository tests. No screens.

**Needs owner first**: approve enabling `btree_gist` in the Supabase project (owner step, not a code change —
plan.md Stages table).

### Schema and migrations

- [ ] T001 Add the `slot_state` enum and the three new tables to `src/lib/db/schema.ts` per data-model.md: `availability_slots` (`data-model.md` `availability_slots.professional_id`, `starts_at`, `duration_minutes`, `state`, `created_at`, `updated_at`), `weekly_days_off` (`data-model.md` `weekly_days_off.professional_id`, `weekdays`), `availability_closures` (`data-model.md` `availability_closures.professional_id`, `cairo_date`, `whole_day`, `starts_at`, `ends_at`, `reason`)
- [ ] T002 Generate `drizzle/0008_availability_tables.sql` from the schema change in T001 via `npx drizzle-kit generate`
- [ ] T003 Hand-write `drizzle/0009_availability_constraints_rls.sql`: `CREATE EXTENSION IF NOT EXISTS btree_gist`; the `EXCLUDE` constraint on `availability_slots` covering every slot state (data-model.md `availability_slots` Constraints, research R-01); `CHECK (duration_minutes BETWEEN 30 AND 120)`; the two `weekly_days_off.weekdays` `CHECK`s (in-range, sorted/de-duplicated — data-model.md `weekly_days_off` Constraints); the `availability_closures` whole-day/range shape `CHECK` (data-model.md `availability_closures` Constraints); the three indexes (`availability_slots_professional_starts_at_idx`, `availability_slots_professional_state_idx`, `availability_closures_professional_date_idx`); enable row security on all three tables with no policies (same pattern as `0001`/`0006`)
- [ ] T004 Verify `drizzle/0009_availability_constraints_rls.sql` touches no Vault secret and no `pg_cron` job from slices 002–003: confirm `drizzle/0002_cron_jobs.sql` and `drizzle/0007_onboarding_cron.sql` are not edited, and that migration 0009 contains no `cron.schedule`/`vault.*` statement (research R-06); record the confirmation in the stage-1 commit message

### Pure rule modules and their tests (parallel — different files)

- [ ] T005 [P] Implement `src/lib/availability/slots.ts`: duration-range check, 06:00–22:00 Cairo-local window + 15-minute boundary, past-date check, midnight-crossing check (FR-002, FR-003, FR-005; data-model.md `availability_slots.duration_minutes`, `starts_at`; research R-05)
- [ ] T006 [P] `tests/unit/availability/slots.test.ts`: one valid case and one rejection case for each of FR-002, FR-003 (window and step, tested separately), FR-005, plus the past-date rejection
- [ ] T007 [P] Implement `src/lib/availability/closures.ts`: whole-day/range shape check (`ends_at > starts_at`, same Cairo date) and protected-slot overlap detection (FR-011; data-model.md `availability_closures.whole_day`, `starts_at`, `ends_at`)
- [ ] T008 [P] `tests/unit/availability/closures.test.ts`: FR-011 rejection when overlapping a `held`/`confirmed` slot, acceptance otherwise; hide/restore computation is read-time only, never a slot write (research R-02)
- [ ] T009 [P] Implement `src/lib/availability/weekly-days-off.ts`: weekday-set validation (0–6, de-duplicated) and the future-occurrence protection check (FR-009; data-model.md `weekly_days_off.weekdays`)
- [ ] T010 [P] `tests/unit/availability/weekly-days-off.test.ts`: FR-009 rejection when an added weekday has a future `held`/`confirmed` occurrence (naming the conflicting date, quickstart Open Technical Question 3), acceptance otherwise
- [ ] T011 [P] Implement `src/lib/availability/visibility.ts`: `canShowAvailabilityToClients(professional: { role: Role })` exactly as contracts/visibility-check.md specifies — pure, no database access (FR-020, research R-03)
- [ ] T012 [P] `tests/unit/availability/visibility.test.ts` per contracts/visibility-check.md's own Test section: `professional` → `true`; `applicant`, `rejected`, `client`, `admin` → `false`. This is the pure module with unit tests that FR-020 requires **before any screen uses it** — no screen in this slice calls it at all (contracts/visibility-check.md "Who calls it, today")
- [ ] T013 [P] Add validation rule `src/lib/validation/rules/slot-window.ts` (06:00–22:00 Cairo local, 15-minute boundary) with Arabic and English messages (Constitution VI)
- [ ] T014 [P] Add validation rule `src/lib/validation/rules/slot-duration.ts` (30–120 minutes) with Arabic and English messages
- [ ] T015 [P] Add validation rule `src/lib/validation/rules/closure-range.ts` (`ends_at > starts_at`, same day) with Arabic and English messages
- [ ] T016 [P] Add validation rule `src/lib/validation/rules/weekday-set.ts` (0–6, de-duplicated) with Arabic and English messages

### Repository

- [ ] T017 Implement `src/lib/availability/repo.ts`: week-view read, overlap-adjacent read, upcoming-closures read, and the transactions that write `availability_slots`/`weekly_days_off`/`availability_closures` (depends on T001–T003)
- [ ] T018 `tests/unit/availability/repo.test.ts` against PGlite: the `EXCLUDE` constraint rejects an overlap in every slot state including `blocked` (research R-01); each `CHECK` constraint rejects its out-of-range case (duration, weekday set, closure shape) (depends on T017)

**Checkpoint**: Data model and every business rule this slice needs are in place and unit tested, with no screen yet.
**Stop here. Commit as its own commit (`stage 1: availability data and rules`). Wait for owner review before Stage 2.**

---

## Phase 2: User Story 1 - Professional adds and removes available time (Priority: P1)

**Goal**: An approved professional adds a slot on the week grid, deletes an unbooked slot, or blocks/unblocks one.

**Independent Test**: As a professional account, add a slot, confirm it appears with state `open`; delete it and
confirm it disappears; add another and block it, confirm it is no longer `open` but still occupies the time.

### Translations (parallel — distinct message keys; all rows are **Draft — pending owner review** per spec.md's Copy
Requiring Owner Review table; the Arabic text is already the neutral rewrite from spec.md's Clarifications where noted)

- [ ] T019 [P] [US1] Add to `messages/ar.json`/`messages/en.json`: `availability.nav_label`, `availability.page_title`, `availability.page_instructions` (neutral rewrite, spec.md Clarifications), `availability.days_off_button`, `availability.view_calendar_button` — Draft — pending owner review
- [ ] T020 [P] [US1] Add `availability.selected_time_heading`, `availability.close_button`, `availability.block_action`, `availability.delete_action`, `availability.unblock_action`, `availability.manage_closures_link`, `availability.open_booking_link` — Draft — pending owner review
- [ ] T021 [P] [US1] Add `availability.add_slot_heading`, `availability.add_slot_submit`, `availability.add_slot_closed_day_error` (dynamic: names the closure, plus a link to `/pro/hours/closures`, FR-005) — Draft — pending owner review
- [ ] T022 [P] [US1] Add `availability.calendar_heading`, `availability.legend_1_2`, `availability.legend_3_4`, `availability.legend_5_plus`, `availability.legend_none`, `availability.legend_day_off`, `availability.week_summary_heading` — Draft — pending owner review (used again by T052's calendar widget)
- [ ] T023 [P] [US1] Add `availability.closures_card_heading`, `availability.weekly_day_off_label`, `availability.no_closures_empty_state`, `availability.add_closure_button` (the closures summary shown on the `/pro/hours` screen itself) — Draft — pending owner review

### Server actions and their tests

- [ ] T024 [US1] Implement `addSlot` in `src/lib/availability/actions.ts` per contracts/server-actions.md: role/status check via `requireProfessionalArea` (FR-015); ownership is by construction (the new row is written with `professional_id = ` the caller's own account id — there is no existing row to own yet); confirmed-session protection does not apply to a create (nothing protected is touched; overlap with a `held`/`confirmed` slot is caught by the pre-check against `slots.ts`/`closures.ts` and, authoritatively, by the database `EXCLUDE` constraint from T003); checks run in order: past date/time → window → step → duration → midnight-crossing → weekly-day-off/closure pre-check → `EXCLUDE` constraint
- [ ] T025 [US1] `tests/unit/availability/actions.test.ts`: one refusal test per `addSlot` check in T024's order (FR-002 through FR-005, plus the closure/weekly-day-off refusal naming the reason with a link, plus the database-level overlap refusal) and one success case
- [ ] T026 [US1] Implement `deleteSlot`, `blockSlot`, `unblockSlot` in `src/lib/availability/actions.ts` per contracts/server-actions.md: role/status check via `requireProfessionalArea`; ownership check (`slot.professionalId === account.id`, refusing a guess at another professional's slot id); confirmed-session protection — `state` must be `open` for delete/block, `blocked` for unblock, and a `held`/`confirmed` slot is always refused with a message pointing to the booking (FR-007)
- [ ] T027 [US1] `tests/unit/availability/actions.test.ts`: ownership refusal for each of the three actions (acting on another professional's slot id); state-refusal for `held`/`confirmed` on delete/block; wrong-state refusal for unblock on a non-`blocked` slot; success case for each action

### Screens (design reference only — never copy markup/scripts, CLAUDE.md)

- [ ] T028 [US1] Implement `components/availability/WeekGrid.tsx` following `design/screens/admin-availability.dc.html` for layout, copy meaning and states; 44px touch targets on grid cells, visible focus order (Constitution VIII); check at 360, 768 and 1280 in both Arabic and English
- [ ] T029 [US1] Implement `components/availability/AddSlotForm.tsx` following `design/screens/admin-availability-slot-web.dc.html`; labelled date/start-time/duration inputs, `aria-live` announcement on add success and on each refusal, 44px targets; check at 360, 768 and 1280 in both Arabic and English
- [ ] T030 [US1] Implement `components/availability/SlotDetailPanel.tsx` (block/delete/unblock) following `design/screens/admin-availability.dc.html`; labelled action buttons, 44px targets, focus returns to the grid cell on close; check at 360, 768 and 1280 in both Arabic and English
- [ ] T031 [US1] Amend `src/app/[locale]/(professional)/pro/hours/page.tsx` (replaces the slice-001 placeholder): calls `requireProfessionalArea` itself (FR-015, not relying on the layout alone); composes WeekGrid + AddSlotForm + SlotDetailPanel; no page reload on add/delete/block/unblock (SC-001)
- [ ] T032 [US1] `tests/e2e/availability.spec.ts` (Chromium only, `--project=chromium`): professional adds a slot via the week grid and sees it appear without reload; deletes an `open` slot and sees it disappear; blocks then unblocks a slot; axe check on `/pro/hours` at 360, 768 and 1280 in both Arabic and English

**Checkpoint**: User Story 1 is fully functional and independently testable.
**Stop here. Commit as its own commit (`stage 2: slot management (US1)`). Wait for owner review before Stage 3.**

---

## Phase 3: User Story 2 - Weekly day off and one-off closures (Priority: P1)

**Goal**: A professional sets weekly days off (default Friday/Saturday) and one-off closures with a private reason.

**Independent Test**: Toggle a weekday in the weekly-day-off control and confirm slots can no longer be added on that
weekday going forward; add a one-off day off over a date with only `open` slots and confirm they are hidden; remove
it and confirm they reappear.

### Translations (parallel)

- [ ] T033 [P] [US2] Add `closures.page_heading`, `closures.back_link`, `closures.weekly_section_heading`, `closures.weekly_section_help`, `closures.weekday_group_aria_label` — Draft — pending owner review
- [ ] T034 [P] [US2] Add `closures.pick_day_heading` (neutral rewrite, spec.md Clarifications), `closures.add_heading`, `closures.type_whole_day_tab`, `closures.type_part_day_tab`, `closures.booked_overlap_warning` (dynamic: names the count, links to the affected bookings, FR-011) — Draft — pending owner review
- [ ] T035 [P] [US2] Add `closures.upcoming_heading`, `closures.no_upcoming_empty_state` (neutral rewrite, spec.md Clarifications), `closures.removal_note` — Draft — pending owner review

### Server actions and their tests

- [ ] T036 [US2] Implement `setWeeklyDaysOff` in `src/lib/availability/actions.ts` per contracts/server-actions.md: role/status check via `requireProfessionalArea`; ownership check (acting on the caller's own `weekly_days_off` row, keyed by `professional_id`); confirmed-session protection — for every weekday being newly added, refuse the whole call if any future occurrence of that weekday carries a `held`/`confirmed` slot, naming the conflicting date(s) (FR-009; quickstart Open Technical Question 3: refuse the whole call, not a partial apply)
- [ ] T037 [US2] `tests/unit/availability/actions.test.ts`: refusal when a newly-added weekday has a future `held`/`confirmed` occurrence (asserts the conflicting date is named); range/de-duplication refusal; success case
- [ ] T038 [US2] Implement `addClosure`/`removeClosure` in `src/lib/availability/actions.ts` per contracts/server-actions.md: role/status check via `requireProfessionalArea`; ownership check on `closureId` for `removeClosure`; confirmed-session protection for `addClosure` — refuse when the range overlaps a `held`/`confirmed` slot, naming the count and linking to the affected bookings (FR-011); `removeClosure` has no protection check — per contract it is never refused (SC-006)
- [ ] T039 [US2] `tests/unit/availability/actions.test.ts`: `addClosure` range-shape refusal, FR-011 overlap refusal (asserts count and link), success case that never writes to `availability_slots` (research R-02); `removeClosure` ownership refusal on another professional's closure, success case
- [ ] T040 [US2] Extend `src/lib/availability/repo.ts` with the read-time visibility query — whether an `open` slot's Cairo date falls inside `weekly_days_off.weekdays` or an `availability_closures` row (FR-012; depends on T017)
- [ ] T041 [US2] `tests/unit/availability/repo.test.ts`: two closures covering the same date — removing one leaves the slot hidden by the other (spec Edge Cases); removing the last closure restores the slot unchanged (SC-006)

### Screens

- [ ] T042 [US2] Implement `components/availability/WeeklyDayOffControl.tsx` following `design/screens/admin-availability-slot-web.dc.html`'s weekly section; labelled weekday toggles, 44px targets, `aria-live` on refusal; check at 360, 768 and 1280 in both Arabic and English
- [ ] T043 [US2] Implement `components/availability/ClosuresList.tsx` and `components/availability/AddClosureForm.tsx` following the same design file; labelled whole-day/part-day tabs, date/time inputs, private reason field (FR-016 — never selected by any query outside the owning professional's own pages), 44px targets, focus order, `aria-live` on add/remove; check at 360, 768 and 1280 in both Arabic and English
- [ ] T044 [US2] Create `src/app/[locale]/(professional)/pro/hours/closures/page.tsx` (new): calls `requireProfessionalArea` itself; composes WeeklyDayOffControl + ClosuresList + AddClosureForm; back link to `/pro/hours`
- [ ] T045 [US2] `tests/e2e/availability.spec.ts` (Chromium only): set a weekly day off and confirm the add-slot form refuses that weekday with a link to manage days off/blocks; add a one-off closure over only-`open` slots, confirm they disappear from the week view, remove it, confirm they reappear; attempt a closure overlapping a seeded `held`/`confirmed` slot and see the refusal with a bookings link; axe check on `/pro/hours/closures` at 360, 768 and 1280 in both Arabic and English

**Checkpoint**: User Stories 1 and 2 both work independently.
**Stop here. Commit as its own commit (`stage 3: weekly day off and closures (US2)`). Wait for owner review before Stage 4.**

---

## Phase 4: User Story 3 - Times display correctly for Africa/Cairo (Priority: P2)

**Goal**: Every stored instant round-trips to the same Cairo wall-clock time regardless of the server's own timezone
or of Egypt's historical DST changes.

**Independent Test**: Create a slot for a given Cairo wall-clock date/time; confirm it round-trips to the same
wall-clock value when read back and formatted in `Africa/Cairo`.

- [ ] T046 [US3] Add `cairoWallClockToUtc(day: CairoDay, hour: number, minute: number): Date` to `src/lib/time.ts` (amended), reusing its existing `Intl`-based zone-name technique (research R-04)
- [ ] T047 [US3] `tests/unit/time-cairo.test.ts`: round-trip `cairoWallClockToUtc`/`formatTime` for one historical Cairo date when Egypt observed a summer offset and one when it did not (e.g. 2023-05-01 vs. 2023-11-01, or 2014-06-15 vs. 2014-12-15 — quickstart.md "Why historical dates prove the timezone rule, not future ones"; SC-004)
- [ ] T048 [US3] Wire `addSlot` (`src/lib/availability/actions.ts`, Stage 2 T024) to build its stored instant through `cairoWallClockToUtc` instead of any ad hoc conversion (FR-014; depends on T046, T024)

**Checkpoint**: The timezone rule is proven independently of the slot-creation workflow and wired into it.
**Stop here. Commit as its own commit (`stage 4: timezone proof (US3)`). Wait for owner review before Stage 5.**

---

## Phase 5: User Story 4 - Availability reflects account status (Priority: P2)

**Goal**: Client-facing availability visibility is decided by the one FR-020 check, ready for a later slice to call.

**Independent Test**: Attempt to reach the availability pages as an applicant and as a rejected account; confirm both
are blocked server-side and redirected to their existing status page (slice 003 behaviour, unchanged).

- [ ] T049 [US4] Review `src/lib/availability/visibility.ts` (built in Stage 1, T011) against contracts/visibility-check.md and confirm its signature and behaviour match exactly; no change expected — if one is needed, make it here, not retroactively in Stage 1
- [ ] T050 [US4] Document, as a code comment at the function's declaration, that this is the single import point the booking slice's future slot-listing query must use (contracts/visibility-check.md "Who calls it, today") — no new screen and no new query are added in this slice (Scope note, spec.md)
- [ ] T051 [US4] Re-run `tests/unit/availability/visibility.test.ts` (Stage 1, T012) unchanged, and re-run the existing slice-003 `requireProfessionalArea`/applicant-rejected guard test to confirm FR-015's existing behaviour is unaffected by this slice

**Checkpoint**: FR-020 is implemented, unit tested, and confirmed not to have disturbed the existing status guard.
**Stop here. Commit as its own commit (`stage 5: visibility check (US4)`). Wait for owner review before Stage 6.**

---

## Phase 6: Finish (Polish & Cross-Cutting)

**Purpose**: The FR-018 convenience calendar, a responsive/accessibility pass across both screens, the full Chromium
e2e flow, and the slice's one full `npm run check`.

- [ ] T052 Implement `components/availability/MiniCalendarHeat.tsx` (FR-018) following `design/screens/admin-availability.dc.html`'s calendar heat widget: one indexed query per visible month grouping `availability_slots` by Cairo date, joined against `weekly_days_off`/`availability_closures` for the day-off marker (quickstart Open Technical Question 4) — not one query per day; reuses the legend keys added in T022; 44px day cells, keyboard navigable, `aria-label`led; check at 360, 768 and 1280 in both Arabic and English
- [ ] T053 Wire `MiniCalendarHeat` into `src/app/[locale]/(professional)/pro/hours/page.tsx` behind the existing "View in calendar" action (`availability.view_calendar_button`, T019)
- [ ] T054 `tests/unit/availability/repo.test.ts`: the calendar heat month-query groups correctly by Cairo date (PGlite)
- [ ] T055 `tests/e2e/availability.spec.ts` (Chromium only): an applicant account and a rejected account each attempting `/pro/hours` and `/pro/hours/closures` directly are redirected to their existing status page, never shown an availability screen (FR-015, slice 003 behaviour unchanged; spec User Story 4 Independent Test)
- [ ] T056 Run the full `tests/e2e/availability.spec.ts` suite (Chromium only) covering every scenario in quickstart.md's Stage 6 row, plus axe checks at 360, 768 and 1280 in both Arabic and English on both screens
- [ ] T057 Run `npm run check` (lint, typecheck, translations, logical-properties, all unit tests, all e2e) once, as this slice's own final gate (CLAUDE.md) — exception: if an earlier stage's targeted test already surfaced something that looks like a regression in an earlier slice, that was run early to localize it, not deferred to here

**Checkpoint**: The whole slice is done.
**Stop here. Commit as its own commit (`stage 6: availability finish`).**

---

## Blocked (Owner Decision Required — not scheduled, no implementation task above depends on these)

- **BLOCKED-1 — Suspension rule for availability.** Adding a `suspendedAt` branch to `canShowAvailabilityToClients`, or
  any other restriction a suspended professional's availability should have, is blocked on the owner's decision for
  spec Open Question 1 (carried from `specs/003-professional-onboarding` Open Question 1: what a suspension restricts
  and who can set it). Nothing in Phases 1–6 depends on this; contracts/visibility-check.md documents exactly how the
  decision plugs in once made.
- **BLOCKED-2 — Share-availability image export.** Building `design/screens/admin-availability-share-web.dc.html`
  (the `share.*` translation rows) is blocked on the owner confirming the scope change recorded in spec Open Question
  2 / Deferred. It is out of scope for this slice regardless, and no task above builds it.
- **BLOCKED-3 — Professional-workspace vs. platform-admin naming.** Whether the `admin-availability*.dc.html` design
  screens are read as the professional's own workspace (this spec's working assumption, spec.md Assumptions) is
  "Owner to confirm," not settled. No task above is named or routed to depend on an "admin" reading — the route is
  `/pro/hours`, independent of this naming question — so nothing here is blocked by it in practice; it is listed to
  keep the open confirmation visible.

---

## Dependencies & Execution Order

- **Phase 1 (Stage 1)**: No dependencies. Blocks every later phase — nothing in Phases 2–6 can start before the
  schema, rules, repo and visibility module exist.
- **Phase 2 (US1)**: Depends on Phase 1. Independent of Phases 3–5.
- **Phase 3 (US2)**: Depends on Phase 1. Independent of Phase 2's screens, though it is sequenced after it per
  plan.md's stage order; T040/T041 extend the same `repo.ts` file T017 created.
- **Phase 4 (US3)**: Depends on Phase 1 (T005's rules use Cairo wall-clock reasoning); T048 also depends on Phase 2's
  T024.
- **Phase 5 (US4)**: Depends on Phase 1 (T011/T012 already built the module); confirms nothing else changed it.
- **Phase 6**: Depends on Phases 2 and 3 (the screens it wires the calendar into and tests end to end).

## Parallel Examples

```text
# Phase 1, pure modules (after T001-T004):
Task: T005 slots.ts / T006 slots.test.ts
Task: T007 closures.ts / T008 closures.test.ts
Task: T009 weekly-days-off.ts / T010 weekly-days-off.test.ts
Task: T011 visibility.ts / T012 visibility.test.ts
Task: T013-T016 validation rules

# Phase 2, translations (before or alongside T024-T032):
Task: T019, T020, T021, T022, T023
```

## Implementation Strategy

Stages run in order, each gated on the previous one's owner review (CLAUDE.md), not in parallel across stages. Within
Phase 1 and within each translation block, tasks marked `[P]` may run in parallel. The MVP is Phases 1–2 (US1): a
professional can add, delete, block and unblock slots. Phases 3–6 are incremental and each stops for review before
the next begins, per plan.md's own Stages table.
