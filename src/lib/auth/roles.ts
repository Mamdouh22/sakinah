/**
 * The five account statuses (data-model.md `account_role`). Public sign-up writes `client` and nothing else.
 * `applicant` and `rejected` come from the professional application (slice 003); `professional` only from an
 * approval by an admin. The column is still called `role` in the database.
 */
export const ROLES = ["client", "applicant", "rejected", "professional", "admin"] as const;

export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/** An applicant or a rejected account: signed in, but not yet (or no longer) a professional. They see `/application` only. */
export function isApplicantStage(role: Role): role is "applicant" | "rejected" {
  return role === "applicant" || role === "rejected";
}
