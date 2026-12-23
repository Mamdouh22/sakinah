---

description: "Task list for the availability slice (004)"
---

# Tasks: Professional Availability

**Input**: Design documents from `/specs/004-availability/` (spec.md, plan.md, data-model.md, research.md,
quickstart.md, contracts/server-actions.md, contracts/visibility-check.md)

**Tests**: Included per CLAUDE.md and the spec's own Test Plan — Vitest unit tests and Chromium-only Playwright e2e,
targeted to each stage. The full `npm run check` runs once, as its own final task (T058).

**Organization**: Six stages, matching plan.md's own "Stages" table. Each stage is independently committable and
reviewable. **Stop after each stage for the owner's review before starting the next.** Stages 2–5 map to the spec's
User Stories 1–4.

## Format: `[ID] [P?] [Story?] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task in the same stage)
- **[US1]/[US2]/[US3]/[US4]**: Which spec user story this task belongs to. Stage 1 (Data and rules) and Stage 6
  (Finish) carry no story label — they are foundational and cross-cutting, per the template's own convention.

## Path Conventions

Single Next.js project at the repository root, as slices 001–003 (plan.md "Structure Decision").

---

## Phase 1: Data and Rules (Stage 1)

**Purpose**: Migrations, schema, every pure rule/visibility/time module this slice needs — including the Cairo
wall-clock conversion `addSlot` depends on — and repository tests against a real Postgres instance. No screens.

**Needs owner first**: approve enabling `btree_gist` in the Supabase project (owner step, not a code change —
plan.md Stages table).

### Schema and migrations

- [x] T001 Add the `slot_state` enum and the three new tables to `src/lib/db/schema.ts` per data-model.md: `availability_slots` (`data-model.md` `availability_slots.professional_id`, `starts_at`, `duration_minutes`, `state`, `created_at`, `updated_at`), `weekly_days_off` (`data-model.md` `weekly_days_off.professional_id`, `weekdays`), `availability_closures` (`data-model.md` `availability_closures.professional_id`, `cairo_date`, `whole_day`, `starts_at`, `ends_at`, `reason`)
- [x] T002 Generate `drizzle/0008_availability_tables.sql` from the schema change in T001 via `npx drizzle-kit generate`
- [x] T003 Hand-write `drizzle/0009_availability_constraints_rls.sql`: `CREATE EXTENSION IF NOT EXISTS btree_gist`; the `EXCLUDE` constraint on `availability_slots` covering every slot state (data-model.md `availability_slots` Constraints, research R-01); `CHECK (duration_minutes BETWEEN 30 AND 120)`; the two `weekly_days_off.weekdays` `CHECK`s (in-range, sorted/de-duplicated — data-model.md `weekly_days_off` Constraints); the `availability_closures` whole-day/range shape `CHECK` (data-model.md `availability_closures` Constraints); the three indexes (`availability_slots_professional_starts_at_idx`, `availability_slots_professional_state_idx`, `availability_closures_professional_date_idx`); enable row security on all three tables with no policies (same pattern as `0001`/`0006`)
- [x] T004 Verify `drizzle/0009_availability_constraints_rls.sql` touches no Vault secret and no `pg_cron` job from slices 002–003: confirm `drizzle/0002_cron_jobs.sql` and `drizzle/0007_onboarding_cron.sql` are not edited, and that migration 0009 contains no `cron.schedule`/`vault.*` statement (research R-06); record the confirmation in the stage-1 commit message

### Pure rule, visibility and time modules, and their tests (parallel — different files)

**Dependency note (constitution VI — one shared validation module, analysis-report.md F1)**: `slot-window.ts` (T015)
and `slot-duration.ts` (T016) are the only place the 06:00–22:00/15-minute-step window and the 30–120-minute
duration range are checked. `slots.ts` (T005) calls into them rather than re-deriving either condition itself — the
same way `src/lib/onboarding/apply.ts` calls `src/lib/validation/rules/years.ts` instead of re-checking its range
itself. T015 and T016 therefore run, and are merged, before T005; T005 is no longer parallel with them.

- [x] T015 [P] Add validation rule `src/lib/validation/rules/slot-window.ts` (06:00–22:00 Cairo local, 15-minute boundary) with Arabic and English messages (Constitution VI) — the only place this condition is checked; `slots.ts` (T005) calls this function and never re-derives the window or step itself
- [x] T016 [P] Add validation rule `src/lib/validation/rules/slot-duration.ts` (30–120 minutes) with Arabic and English messages (Constitution VI) — the only place this TypeScript-level condition is checked; `slots.ts` (T005) calls this function and never re-derives the range itself (the database `CHECK` in T003 enforces the same range independently, as defence in depth, not as a second source of the rule)
- [x] T005 Implement `src/lib/availability/slots.ts`: calls `slot-window.ts` (T015) for the 06:00–22:00/15-minute-step check and `slot-duration.ts` (T016) for the duration-range check — no re-implementation of either condition — plus its own past-date check and midnight-crossing check, which have no `validation/rules/` counterpart (FR-002, FR-003, FR-005; data-model.md `availability_slots.duration_minutes`, `starts_at`; research R-05). **Depends on T015, T016.**
- [x] T006 [P] `tests/unit/availability/slots.test.ts`: one valid case and one rejection case for each of FR-002, FR-003 (window and step, tested separately), FR-005, plus the past-date rejection
- [x] T007 [P] Implement `src/lib/availability/closures.ts`: whole-day/range shape check (`ends_at > starts_at`, same Cairo date) and protected-slot overlap detection (FR-011; data-model.md `availability_closures.whole_day`, `starts_at`, `ends_at`)
- [x] T008 [P] `tests/unit/availability/closures.test.ts`: FR-011 rejection when overlapping a `held`/`confirmed` slot, acceptance otherwise; hide/restore computation is read-time only, never a slot write (research R-02)
- [x] T009 [P] Implement `src/lib/availability/weekly-days-off.ts`: weekday-set validation (0–6, de-duplicated) and the future-occurrence protection check (FR-009; data-model.md `weekly_days_off.weekdays`)
- [x] T010 [P] `tests/unit/availability/weekly-days-off.test.ts`: FR-009 rejection when an added weekday has a future `held`/`confirmed` occurrence (naming the conflicting date, quickstart Open Technical Question 3), acceptance otherwise
- [x] T011 [P] Implement `src/lib/availability/visibility.ts`: `canShowAvailabilityToClients(professional: { role: Role })` exactly as contracts/visibility-check.md specifies — pure, no database access (FR-020, research R-03)
- [x] T012 [P] `tests/unit/availability/visibility.test.ts` per contracts/visibility-check.md's own Test section: `professional` → `true`; `applicant`, `rejected`, `client`, `admin` → `false`. This is the pure module with unit tests that FR-020 requires **before any screen uses it** — no screen in this slice calls it at all (contracts/visibility-check.md "Who calls it, today")
- [x] T013 [P] Add `cairoWallClockToUtc(day: CairoDay, hour: number, minute: number): Date` to `src/lib/time.ts` (amended), reusing its existing `Intl`-based zone-name technique (research R-04). **Moved here from Stage 4**: Stage 2's `addSlot` (T026) calls this function directly, so it must exist before Stage 2, not after it.
- [x] T014 [P] `tests/unit/time-cairo.test.ts`: ordinary round-trip test for `cairoWallClockToUtc`/`formatTime` (a present-day Cairo date, independent of the server process's own local timezone setting) — enough to prove the function `addSlot` depends on works, before `addSlot` is built. The historical summer-offset-vs-not proof required by SC-004 stays in Stage 4 (T048), where the timezone user story is independently tested.
- [x] T017 [P] Add validation rule `src/lib/validation/rules/closure-range.ts` (`ends_at > starts_at`, same day) with Arabic and English messages
- [x] T018 [P] Add validation rule `src/lib/validation/rules/weekday-set.ts` (0–6, de-duplicated) with Arabic and English messages

### Repository

- [x] T019 Implement `src/lib/availability/repo.ts`: week-view read, overlap-adjacent read, upcoming-closures read, and the transactions that write `availability_slots`/`weekly_days_off`/`availability_closures` (depends on T001–T003)
- [x] T020 `tests/unit/availability/repo.test.ts` against a real Postgres instance (see "Open Technical Question: repo-test database" below — not PGlite): the `EXCLUDE` constraint rejects an overlap in every slot state including `blocked` (research R-01) and accepts two slots that exactly abut with zero gap (FR-017 — the authoritative, database-level half of the same proof T027 makes at the action level); each `CHECK` constraint rejects its out-of-range case (duration, weekday set, closure shape) (depends on T017)

**Checkpoint**: Data model and every business rule and time conversion this slice needs are in place and unit tested,
with no screen yet.
**Stop here. Commit as its own commit (`stage 1: availability data and rules`). Wait for owner review before Stage 2.**

---

## Phase 2: User Story 1 - Professional adds and removes available time (Priority: P1)

**Goal**: An approved professional adds a slot on the week grid, deletes an unbooked slot, or blocks/unblocks one.

**Independent Test**: As a professional account, add a slot, confirm it appears with state `open`; delete it and
confirm it disappears; add another and block it, confirm it is no longer `open` but still occupies the time.

**Needs owner first**: approve the G50 narrow-width answer for the week grid, recorded in T029a (owner decision, not
a code change — analysis-report.md F5), before T030 is built.

### Translations (parallel — distinct message keys; all rows are **Draft — pending owner review** per spec.md's Copy
Requiring Owner Review table; the Arabic text is already the neutral rewrite from spec.md's Clarifications where noted)

- [x] T021 [P] [US1] Add to `messages/ar.json`/`messages/en.json`: `availability.nav_label`, `availability.page_title`, `availability.page_instructions` (neutral rewrite, spec.md Clarifications), `availability.days_off_button`, `availability.view_calendar_button` — Draft — pending owner review
- [x] T022 [P] [US1] Add `availability.selected_time_heading`, `availability.close_button`, `availability.block_action`, `availability.delete_action`, `availability.unblock_action`, `availability.manage_closures_link`, `availability.open_booking_link` — Draft — pending owner review
- [x] T023 [P] [US1] Add `availability.add_slot_heading`, `availability.add_slot_submit`, `availability.add_slot_closed_day_error` (dynamic: names the closure, plus a link to `/pro/hours/closures`, FR-005) — Draft — pending owner review
- [x] T024 [P] [US1] Add `availability.calendar_heading`, `availability.legend_1_2`, `availability.legend_3_4`, `availability.legend_5_plus`, `availability.legend_none`, `availability.legend_day_off`, `availability.week_summary_heading` — Draft — pending owner review (used again by T053's calendar widget)
- [x] T025 [P] [US1] Add `availability.closures_card_heading`, `availability.weekly_day_off_label`, `availability.no_closures_empty_state`, `availability.add_closure_button` (the closures summary shown on the `/pro/hours` screen itself) — Draft — pending owner review

### Server actions and their tests

- [x] T026 [US1] Implement `addSlot` in `src/lib/availability/actions.ts` per contracts/server-actions.md (FR-001: the professional creates a slot by date, start time and duration): role/status check via `requireProfessionalArea` (FR-015); ownership is by construction (the new row is written with `professional_id = ` the caller's own account id — there is no existing row to own yet); confirmed-session protection does not apply to a create (nothing protected is touched; overlap with a `held`/`confirmed` slot is caught by the pre-check against `slots.ts`/`closures.ts` and, authoritatively, by the database `EXCLUDE` constraint from T003 — FR-004); builds its stored instant through `cairoWallClockToUtc` (Stage 1, T013) from the start, never an ad hoc conversion (FR-014); checks run in order: past date/time → window → step → duration → midnight-crossing → weekly-day-off/closure pre-check → `EXCLUDE` constraint
- [x] T027 [US1] `tests/unit/availability/actions.test.ts`: one refusal test per `addSlot` check in T026's order (FR-002 through FR-005, plus the closure/weekly-day-off refusal naming the reason with a link, plus the database-level overlap refusal) and one success case; **FR-017 (no minimum buffer)**: a dedicated success-case assertion, distinct from the generic success case above, that a slot added to exactly abut an existing slot (back-to-back, zero gap) is accepted — per spec.md's Edge Cases and Test Plan ("adjacent slots with zero gap are accepted")
- [x] T028 [US1] Implement `deleteSlot`, `blockSlot`, `unblockSlot` in `src/lib/availability/actions.ts` per contracts/server-actions.md (FR-006: delete or block an `open` slot, unblock a `blocked` slot back to `open`): role/status check via `requireProfessionalArea`; ownership check (`slot.professionalId === account.id`, refusing a guess at another professional's slot id); confirmed-session protection — `state` must be `open` for delete/block, `blocked` for unblock, and a `held`/`confirmed` slot is always refused with a message pointing to the booking, never written to (FR-007, FR-013)
- [x] T029 [US1] `tests/unit/availability/actions.test.ts`: ownership refusal for each of the three actions (acting on another professional's slot id); state-refusal for `held`/`confirmed` on delete/block; wrong-state refusal for unblock on a non-`blocked` slot; success case for each action

### Screens (design reference only — never copy markup/scripts, CLAUDE.md)

- [ ] T029a [US1] **(IN PROGRESS: G50 written to `design-system-gaps.md` as PROPOSED; owner approval still pending, T030 to T034 blocked on it)** **Confirmed design-system gap (analysis-report.md F5, Constitution VII)**: `design/screens/admin-availability.dc.html`'s week grid (seven day columns of absolutely-positioned, time-labelled slot blocks) is frozen at a single 1280px preview width, and `design-system/sakina-design-system.html`'s own documented calendar patterns ("week strip," "heat month") are a simpler day-selector widget, not this dense hourly grid — neither gives a 360/768px variant for it. Record this as G50 in a new `specs/004-availability/design-system-gaps.md` (numbering continues from slice 003's G40–G49), with a proposed narrow-width answer (e.g. a single-day agenda list at 360, the full seven-column grid from 768 up, per Constitution II's own "single-day calendar views" example), and get the owner's approval **before** T030 is built. The heat-month widget (T053) needs no new gap entry — its 7-cell, 36px grid already fits 360px under the existing documented pattern.
- [ ] T030 [US1] Implement `components/availability/WeekGrid.tsx` following `design/screens/admin-availability.dc.html` for layout, copy meaning and states, and the G50 narrow-width answer approved in T029a; 44px touch targets on grid cells, visible focus order (Constitution VIII); check at 360, 768 and 1280 in both Arabic and English
- [ ] T031 [US1] Implement `components/availability/AddSlotForm.tsx` following `design/screens/admin-availability-slot-web.dc.html`; labelled date/start-time/duration inputs, `aria-live` announcement on add success and on each refusal, 44px targets; check at 360, 768 and 1280 in both Arabic and English
- [ ] T032 [US1] Implement `components/availability/SlotDetailPanel.tsx` (block/delete/unblock) following `design/screens/admin-availability.dc.html`; labelled action buttons, 44px targets, focus returns to the grid cell on close; check at 360, 768 and 1280 in both Arabic and English
- [ ] T033 [US1] Amend `src/app/[locale]/(professional)/pro/hours/page.tsx` (replaces the slice-001 placeholder): calls `requireProfessionalArea` itself (FR-015, not relying on the layout alone); composes WeekGrid + AddSlotForm + SlotDetailPanel; no page reload on add/delete/block/unblock (SC-001)
- [ ] T034 [US1] `tests/e2e/availability.spec.ts` (Chromium only, `--project=chromium`): professional adds a slot via the week grid and sees it appear without reload; deletes an `open` slot and sees it disappear; blocks then unblocks a slot; axe check on `/pro/hours` at 360, 768 and 1280 in both Arabic and English

**Checkpoint**: User Story 1 is fully functional and independently testable.
**Stop here. Commit as its own commit (`stage 2: slot management (US1)`). Wait for owner review before Stage 3.**

---

## Phase 3: User Story 2 - Weekly day off and one-off closures (Priority: P1)

**Goal**: A professional sets weekly days off (default Friday/Saturday) and one-off closures with a private reason.

**Independent Test**: Toggle a weekday in the weekly-day-off control and confirm slots can no longer be added on that
weekday going forward; add a one-off day off over a date with only `open` slots and confirm they are hidden; remove
it and confirm they reappear.

### Translations (parallel)

- [ ] T035 [P] [US2] Add `closures.page_heading`, `closures.back_link`, `closures.weekly_section_heading`, `closures.weekly_section_help`, `closures.weekday_group_aria_label` — Draft — pending owner review
- [ ] T036 [P] [US2] Add `closures.pick_day_heading` (neutral rewrite, spec.md Clarifications), `closures.add_heading`, `closures.type_whole_day_tab`, `closures.type_part_day_tab`, `closures.booked_overlap_warning` (dynamic: names the count, links to the affected bookings, FR-011) — Draft — pending owner review
- [ ] T037 [P] [US2] Add `closures.upcoming_heading`, `closures.no_upcoming_empty_state` (neutral rewrite, spec.md Clarifications), `closures.removal_note` — Draft — pending owner review

### Server actions and their tests

- [ ] T038 [US2] Implement `setWeeklyDaysOff` in `src/lib/availability/actions.ts` per contracts/server-actions.md (FR-008: the professional sets the weekly day-off set, defaulting to Friday/Saturday): role/status check via `requireProfessionalArea`; ownership check (acting on the caller's own `weekly_days_off` row, keyed by `professional_id`); confirmed-session protection — for every weekday being newly added, refuse the whole call if any future occurrence of that weekday carries a `held`/`confirmed` slot, never overwriting it, naming the conflicting date(s) (FR-009, FR-013; quickstart Open Technical Question 3: refuse the whole call, not a partial apply)
- [ ] T039 [US2] `tests/unit/availability/actions.test.ts`: refusal when a newly-added weekday has a future `held`/`confirmed` occurrence (asserts the conflicting date is named); range/de-duplication refusal; success case
- [ ] T040 [US2] Implement `addClosure`/`removeClosure` in `src/lib/availability/actions.ts` per contracts/server-actions.md (FR-010: create a one-off day off or block, a whole date or a start–end range, with a private optional reason): role/status check via `requireProfessionalArea`; ownership check on `closureId` for `removeClosure`; confirmed-session protection for `addClosure` — refuse when the range overlaps a `held`/`confirmed` slot, never overwriting it, naming the count and linking to the affected bookings (FR-011, FR-013); `removeClosure` has no protection check — per contract it is never refused (SC-006)
- [ ] T041 [US2] `tests/unit/availability/actions.test.ts`: `addClosure` range-shape refusal, FR-011 overlap refusal (asserts count and link), success case that never writes to `availability_slots` (research R-02); `removeClosure` ownership refusal on another professional's closure, success case
- [ ] T042 [US2] Extend `src/lib/availability/repo.ts` with the read-time visibility query — whether an `open` slot's Cairo date falls inside `weekly_days_off.weekdays` or an `availability_closures` row (FR-012; depends on T019)
- [ ] T043 [US2] `tests/unit/availability/repo.test.ts` against the same real Postgres instance as T020 (not PGlite): two closures covering the same date — removing one leaves the slot hidden by the other (spec Edge Cases); removing the last closure restores the slot unchanged (SC-006)

### Screens

- [ ] T044 [US2] Implement `components/availability/WeeklyDayOffControl.tsx` following `design/screens/admin-availability-slot-web.dc.html`'s weekly section; labelled weekday toggles, 44px targets, `aria-live` on refusal; check at 360, 768 and 1280 in both Arabic and English
- [ ] T045 [US2] Implement `components/availability/ClosuresList.tsx` and `components/availability/AddClosureForm.tsx` following the same design file; labelled whole-day/part-day tabs, date/time inputs, private reason field (FR-016 — never selected by any query outside the owning professional's own pages), 44px targets, focus order, `aria-live` on add/remove; check at 360, 768 and 1280 in both Arabic and English
- [ ] T046 [US2] Create `src/app/[locale]/(professional)/pro/hours/closures/page.tsx` (new): calls `requireProfessionalArea` itself; composes WeeklyDayOffControl + ClosuresList + AddClosureForm; back link to `/pro/hours`
- [ ] T047 [US2] `tests/e2e/availability.spec.ts` (Chromium only): set a weekly day off and confirm the add-slot form refuses that weekday with a link to manage days off/blocks; add a one-off closure over only-`open` slots, confirm they disappear from the week view, remove it, confirm they reappear; attempt a closure overlapping a seeded `held`/`confirmed` slot and see the refusal with a bookings link; axe check on `/pro/hours/closures` at 360, 768 and 1280 in both Arabic and English

**Checkpoint**: User Stories 1 and 2 both work independently.
**Stop here. Commit as its own commit (`stage 3: weekly day off and closures (US2)`). Wait for owner review before Stage 4.**

---

## Phase 4: User Story 3 - Times display correctly for Africa/Cairo (Priority: P2)

**Goal**: Prove, at the historical-date level SC-004 requires, that `cairoWallClockToUtc` (built and ordinarily
round-trip tested in Stage 1 — T013, T014, because `addSlot` depended on it from Stage 2 onward) resolves by the
`Africa/Cairo` zone name and not a fixed offset.

**Independent Test**: Format the same stored instant in `Africa/Cairo` for a date Egypt observed a summer offset and
a date it did not, and confirm both display as the wall-clock time originally entered.

- [ ] T048 [US3] `tests/unit/time-cairo.test.ts`: round-trip `cairoWallClockToUtc`/`formatTime` for one historical Cairo date when Egypt observed a summer offset and one when it did not (e.g. 2023-05-01 vs. 2023-11-01, or 2014-06-15 vs. 2014-12-15 — quickstart.md "Why historical dates prove the timezone rule, not future ones"; SC-004). No new implementation — this exercises the function Stage 1 already built and wired into `addSlot` (Stage 2, T026).

**Checkpoint**: The timezone rule is proven at the historical-date level SC-004 requires, on top of the ordinary
round-trip already proven in Stage 1 and already in use since Stage 2.
**Stop here. Commit as its own commit (`stage 4: timezone proof (US3)`). Wait for owner review before Stage 5.**

---

## Phase 5: User Story 4 - Availability reflects account status (Priority: P2)

**Goal**: Confirm the FR-020 visibility check this slice proves is correct and ready, and record where the booking
slice must call it — that call site itself is the client-facing view, which slice 004 does not build (Scope note,
spec.md: "the client-facing slot picker... slice 3").

**Independent Test**: Attempt to reach the availability pages as an applicant and as a rejected account; confirm both
are blocked server-side and redirected to their existing status page (slice 003 behaviour, unchanged). (There is no
independent test for the client-facing visibility call itself in this slice — there is no client-facing screen here
to test it from; `canShowAvailabilityToClients` is proven at the unit level only, per contracts/visibility-check.md.)

- [ ] T049 [US4] Review `src/lib/availability/visibility.ts` (built in Stage 1, T011) against contracts/visibility-check.md and confirm its signature and behaviour match exactly; no change expected — if one is needed, make it here, not retroactively in Stage 1
- [ ] T050 [US4] Document, as a code comment at the function's declaration, that this is the single import point the booking slice's future slot-listing query must use (contracts/visibility-check.md "Who calls it, today")
- [ ] T051 [US4] Record the call point in `specs/004-availability/contracts/visibility-check.md` itself (amend its "Who calls it, today" section): state explicitly that the function is proven and ready in this slice, that its one real call site is the client-facing slot-listing view, and that view belongs to slice 3 ("Discovery and booking"), not slice 004 — so slice 3 knows exactly where to call it without re-deriving the decision
- [ ] T052 [US4] Re-run `tests/unit/availability/visibility.test.ts` (Stage 1, T012) unchanged, and re-run the existing slice-003 `requireProfessionalArea`/applicant-rejected guard test to confirm FR-015's existing behaviour is unaffected by this slice

**Checkpoint**: FR-020 is implemented, unit tested, documented at its one future call point, and confirmed not to have
disturbed the existing status guard.
**Stop here. Commit as its own commit (`stage 5: visibility check (US4)`). Wait for owner review before Stage 6.**

---

## Phase 6: Finish (Polish & Cross-Cutting)

**Purpose**: The FR-018 convenience calendar, a responsive/accessibility pass across both screens, the full Chromium
e2e flow, and the slice's one full `npm run check`.

- [ ] T053 Implement `components/availability/MiniCalendarHeat.tsx` (FR-018) following `design/screens/admin-availability.dc.html`'s calendar heat widget: one indexed query per visible month grouping `availability_slots` by Cairo date, joined against `weekly_days_off`/`availability_closures` for the day-off marker (quickstart Open Technical Question 4) — not one query per day; reuses the legend keys added in T024; 44px day cells, keyboard navigable, `aria-label`led; check at 360, 768 and 1280 in both Arabic and English
- [ ] T054 Wire `MiniCalendarHeat` into `src/app/[locale]/(professional)/pro/hours/page.tsx` behind the existing "View in calendar" action (`availability.view_calendar_button`, T021)
- [ ] T055 `tests/unit/availability/repo.test.ts` against the same real Postgres instance as T020/T043 (not PGlite): the calendar heat month-query groups correctly by Cairo date
- [ ] T056 `tests/e2e/availability.spec.ts` (Chromium only): an applicant account and a rejected account each attempting `/pro/hours` and `/pro/hours/closures` directly are redirected to their existing status page, never shown an availability screen (FR-015, slice 003 behaviour unchanged; spec User Story 4 Independent Test)
- [ ] T057 Run the full `tests/e2e/availability.spec.ts` suite (Chromium only) covering every scenario in quickstart.md's Stage 6 row, plus axe checks at 360, 768 and 1280 in both Arabic and English on both screens
- [ ] T058 Run `npm run check` (lint, typecheck, translations, logical-properties, all unit tests, all e2e) once, as this slice's own final gate (CLAUDE.md) — exception: if an earlier stage's targeted test already surfaced something that looks like a regression in an earlier slice, that was run early to localize it, not deferred to here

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

## Owner Confirmation Needed (does not block any task above)

- **Professional-workspace vs. platform-admin naming.** Whether the `admin-availability*.dc.html` design screens are
  read as the professional's own workspace (this spec's working assumption, spec.md Assumptions) is "Owner to
  confirm," not settled. This is **not** on the Blocked list above because it blocks nothing: no task in Phases 1–6
  is named after or routed through an "admin" reading — the route is `/pro/hours` throughout, independent of this
  naming question. Listed here only so the open confirmation stays visible.

## Open Technical Question: repo-test database (not PGlite)

brief.md §15 names only "Vitest for rules (booking, commission), Playwright for flows" — it does not name PGlite.
Stage 1's repo tests (T020) and the later repo tests that extend them (T043, T055) therefore run against a real
Postgres instance instead of PGlite. This changes only this slice's own new tests; it does not remove the existing
`@electric-sql/pglite` dev dependency. `tests/unit/db/harness.ts`, which slices 002/003's own repo tests use, gained one
line in Stage 1: it now loads PGlite's `btree_gist` extension, because migration `0009` (in the journal, so the harness
runs it) says `CREATE EXTENSION btree_gist`, which PGlite refuses unless the extension is passed in. Nothing else in the
harness changed.

**Recommended default**: a dedicated test schema on the existing Supabase project, reached through the connection
settings already present in `.env.local`, truncating the three new tables between tests. This adds no new npm
package and no new service — the Supabase project already exists — so it needs no owner sign-off on its own.

**Owner to confirm, only if chosen instead**: a Postgres service container in the Playwright/CI job, if a shared
Supabase test schema turns out to be unsuitable for CI isolation or speed. This alternative is flagged for owner
confirmation specifically because, unlike the recommended default, it adds a new CI service.

---

## Dependencies & Execution Order

- **Phase 1 (Stage 1)**: No dependencies. Blocks every later phase — nothing in Phases 2–6 can start before the
  schema, rules, repo, visibility module and `cairoWallClockToUtc` exist.
- **Phase 2 (US1)**: Depends on Phase 1, including T013 (`cairoWallClockToUtc`), which `addSlot` (T026) calls directly
  from the start. Independent of Phases 3–5.
- **Phase 3 (US2)**: Depends on Phase 1. Independent of Phase 2's screens, though it is sequenced after it per
  plan.md's stage order; T042/T043 extend the same `repo.ts` file T019 created.
- **Phase 4 (US3)**: Depends on Phase 1 (T013/T014 already built and ordinarily tested the function) and, to prove
  the business action end to end, on Phase 2 (T026 already calls it). Adds no new implementation, only the
  historical-date proof.
- **Phase 5 (US4)**: Depends on Phase 1 (T011/T012 already built the module); confirms nothing else changed it and
  records its call point for slice 3.
- **Phase 6**: Depends on Phases 2 and 3 (the screens it wires the calendar into and tests end to end).

## Parallel Examples

```text
# Phase 1, pure modules (after T001-T004):
Task: T015 slot-window.ts / T016 slot-duration.ts / T017 closure-range.ts / T018 weekday-set.ts (validation rules, no dependency on T005/T007/T009)
Task: T005 slots.ts (depends on T015, T016) / T006 slots.test.ts
Task: T007 closures.ts / T008 closures.test.ts
Task: T009 weekly-days-off.ts / T010 weekly-days-off.test.ts
Task: T011 visibility.ts / T012 visibility.test.ts
Task: T013 cairoWallClockToUtc / T014 time-cairo.test.ts

# Phase 2, translations (before or alongside T026-T034):
Task: T021, T022, T023, T024, T025
```

## Implementation Strategy

Stages run in order, each gated on the previous one's owner review (CLAUDE.md), not in parallel across stages. Within
Phase 1 and within each translation block, tasks marked `[P]` may run in parallel. The MVP is Phases 1–2 (US1): a
professional can add, delete, block and unblock slots. Phases 3–6 are incremental and each stops for review before
the next begins, per plan.md's own Stages table.
