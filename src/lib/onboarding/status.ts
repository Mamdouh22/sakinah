/**
 * The application state machine (data-model.md "State changes in one place", research R-03). Pure: it only says which
 * moves are allowed. Nothing here writes to a database.
 *
 * Cites data-model.md `professional_applications.status`.
 */
export const APPLICATION_STATUSES = ["awaiting_email", "under_review", "needs_info", "rejected", "approved"] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const APPLICATION_EVENTS = ["email_confirmed", "approve", "needs_info", "reject", "resubmit"] as const;
export type ApplicationEvent = (typeof APPLICATION_EVENTS)[number];

const MOVES: Record<ApplicationStatus, Partial<Record<ApplicationEvent, ApplicationStatus>>> = {
  awaiting_email: { email_confirmed: "under_review" },
  under_review: { approve: "approved", needs_info: "needs_info", reject: "rejected" },
  needs_info: { resubmit: "under_review" },
  rejected: {},
  approved: {},
};

/** The status after `event`, or null when the event is not allowed in `from`. */
export function nextStatus(from: ApplicationStatus, event: ApplicationEvent): ApplicationStatus | null {
  return MOVES[from][event] ?? null;
}

export function canMove(from: ApplicationStatus, to: ApplicationStatus): boolean {
  return Object.values(MOVES[from]).includes(to);
}

/** Open means "not decided for good": a person may have only one open application at a time (FR-008). */
export function isOpen(status: ApplicationStatus): boolean {
  return status === "awaiting_email" || status === "under_review" || status === "needs_info";
}
