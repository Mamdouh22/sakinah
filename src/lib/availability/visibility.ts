import type { Role } from "@/lib/auth/roles";

/**
 * FR-020: whether a professional's availability may be shown to clients. Pure, no database access
 * (contracts/visibility-check.md, research R-03).
 *
 * Today only an approved `professional` qualifies; `applicant`, `rejected`, `client` and `admin` do not. A suspension
 * rule is owner decision BLOCKED-1 (spec Open Question 1) and is deliberately not built here: when it is decided, it is
 * added by changing this one function, without touching `availability_slots`, `weekly_days_off` or `availability_closures`.
 */
export function canShowAvailabilityToClients(professional: { role: Role }): boolean {
  return professional.role === "professional";
}
