/**
 * The filters of the admin's applications list. In a plain module (no "use client", no server code) so both the list
 * component in the browser and the page on the server read the same real array.
 */
export const ADMIN_LIST_FILTERS = ["all", "under_review", "needs_info", "approved", "rejected"] as const;
export type AdminListFilter = (typeof ADMIN_LIST_FILTERS)[number];

export const isAdminListFilter = (value: unknown): value is AdminListFilter => (ADMIN_LIST_FILTERS as readonly unknown[]).includes(value);

/** The three decisions an admin can take, and the word the list page gets back in `?decided=` to confirm one. */
export const DECISIONS_DONE = ["approve", "needs_info", "reject"] as const;
export type DecisionDone = (typeof DECISIONS_DONE)[number];
export const isDecisionDone = (value: unknown): value is DecisionDone => (DECISIONS_DONE as readonly unknown[]).includes(value);
