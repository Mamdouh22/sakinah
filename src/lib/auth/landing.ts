import type { Role } from "./roles";

/** Where each role lands after sign-in (contracts/routes-and-guards.md). Paths carry no locale prefix. */
const LANDING: Record<Role, string> = {
  client: "/client/next-session",
  applicant: "/application",
  rejected: "/application",
  professional: "/pro/calendar",
  admin: "/admin",
};

/** The one function used by sign-in, by the "already signed in" redirect and by the guard redirects. */
export function landingPathFor(role: Role): string {
  return LANDING[role];
}

/** The first path segment that belongs to each role's area. `applicant` and `rejected` share `application`. */
export const AREA_SEGMENT: Record<Role, string> = {
  client: "client",
  applicant: "application",
  rejected: "application",
  professional: "pro",
  admin: "admin",
};
