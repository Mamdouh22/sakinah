# Contract: The FR-020 Visibility Check

## Why this exists

FR-020: whether a professional's availability may be shown to clients must be decided by one server-side function,
not re-implemented by every caller, so that a future suspension rule (spec Open Question 1 — **Owner decision
required**, not decided in this slice) can be added by changing this one function, without touching
`availability_slots`, `weekly_days_off` or `availability_closures`.

## The function

```ts
// src/lib/availability/visibility.ts
export function canShowAvailabilityToClients(professional: { role: Role }): boolean {
  return professional.role === "professional";
}
```

Pure, no database access, no `server-only` import needed — but every caller that *obtains* the `role` it passes in
must itself be server code (the booking slice's slot-listing query reads `profiles.role` from the database, not from
anything the browser sent).

## Who calls it, today

Nobody yet — this slice has no client-facing slot listing (Scope note, spec.md). The function exists and is unit
tested now so that when the booking slice (slice 3, "Discovery and booking") builds its slot-listing query, it has
exactly one import to make instead of a new status check of its own.

## How a later suspension rule plugs in

When spec Open Question 1 is decided, the change is:
1. Add the field the decision needs (for example `suspendedAt: Date | null`, already present on
   `professional_accounts` from slice 003, unused by availability until now) to the function's input type.
2. Add the one new branch the decision specifies (for example `return professional.role === "professional" && !professional.suspendedAt`).
3. Nothing in `availability_slots`, `weekly_days_off`, or `availability_closures` changes, and nothing at the (future)
   call site changes beyond passing the one new field through.

This slice does not pre-build that branch, parameter, or test — Open Question 1 is explicitly not decided here —
but the shape above is why the recommendation in research.md R-03 is a plain object input, not a bare `Role`.

## Test

`tests/unit/availability/visibility.test.ts`: `professional` → `true`; `applicant`, `rejected`, `client`, `admin` →
`false`. No suspension case is tested (the input type carries no such field yet).
