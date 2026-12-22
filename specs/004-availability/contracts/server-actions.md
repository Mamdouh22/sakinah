# Contracts: Server Actions

Every action below lives in `src/lib/availability/actions.ts`. Every one of them:
1. Calls `requireProfessionalArea(path)` (existing, `src/lib/auth/guards.ts`) — refuses `applicant`/`rejected`/signed-out, redirects to `/application` or sign-in (FR-015, unchanged from slice 003).
2. Then checks **ownership**: the slot/closure/weekly-day-off row being acted on belongs to `requireProfessionalArea`'s returned account id. A professional can never act on another professional's row, even by guessing an id.
3. Runs the relevant pure rule from `src/lib/availability/{slots,closures,weekly-days-off}.ts` before any write.
4. On refusal, returns a typed error naming the reason (brief.md §8), never a generic failure.

No action is reachable by a `client` or `admin` account; "who may call it" below means "which account owns the
data," since the role gate is identical for all six.

## `addSlot`

**Input**: `cairoDate` (`CairoDay.key`), `hour`, `minute`, `durationMinutes`.

**Checks, in order**: past date/time → 06:00–22:00 window → 15-minute step → duration 30–120 → midnight-crossing →
falls on a weekly day off or active closure (app-level pre-check, friendlier error) → database `EXCLUDE` constraint
(authoritative overlap guard, R-01).

**Output**: the new slot (`open`), or a refusal naming the first failing reason (FR-002–FR-005); a closure-caused
refusal includes a link to `/pro/hours/closures` (FR-005).

## `deleteSlot` / `blockSlot` / `unblockSlot`

**Input**: `slotId`.

**Checks**: ownership; `state` must be `open` for delete/block, `blocked` for unblock. A `held`/`confirmed` slot is
always refused, with a message pointing to the booking instead (FR-007).

**Output**: updated slot, or refusal.

## `setWeeklyDaysOff`

**Input**: the full new `weekdays` set (0–6).

**Checks**: values in range, de-duplicated (database `CHECK`s are the authoritative guard; the action also
pre-validates for a friendlier error); for every weekday being **added** that was not already in the set, no future
occurrence of that weekday may carry a `held`/`confirmed` slot (FR-009) — refusal names the conflicting date(s).

**Output**: the new set, or refusal.

## `addClosure`

**Input**: `cairoDate`, either `wholeDay: true` or a `{ startHour, startMinute, endHour, endMinute }` range, optional
`reason`.

**Checks**: range shape (`ends_at > starts_at`, same-day); no overlap with any `held`/`confirmed` slot (FR-011) —
refusal names the count and links to the affected bookings (table row `closures.booked_overlap_warning`, spec.md).

**Output**: the new closure, or refusal. Never changes any `availability_slots` row (research R-02).

## `removeClosure`

**Input**: `closureId`.

**Checks**: ownership only — removing a closure is never refused; it simply stops hiding whatever it was hiding
(SC-006).

**Output**: success. The slots it had hidden reappear because nothing about them changed (research R-02).

## Not a user-facing action: reading a professional's own week

The week-grid and closures-list reads are plain authenticated queries (`repo.ts`), not listed above because they
write nothing; they still call `requireProfessionalArea` and filter by the caller's own `professional_id`, and the
`closures.reason` column is included (it is the owning professional reading their own data — FR-016's restriction is
about *other* readers).
