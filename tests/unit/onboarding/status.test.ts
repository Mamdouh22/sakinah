import { describe, expect, it } from "vitest";
import { APPLICATION_EVENTS, APPLICATION_STATUSES, canMove, isOpen, nextStatus, type ApplicationEvent, type ApplicationStatus } from "@/lib/onboarding/status";

// data-model.md "State changes in one place", research R-03.
const ALLOWED: Array<[ApplicationStatus, ApplicationEvent, ApplicationStatus]> = [
  ["awaiting_email", "email_confirmed", "under_review"],
  ["under_review", "approve", "approved"],
  ["under_review", "needs_info", "needs_info"],
  ["under_review", "reject", "rejected"],
  ["needs_info", "resubmit", "under_review"],
];

describe("application state machine", () => {
  it.each(ALLOWED)("%s + %s -> %s", (from, event, to) => {
    expect(nextStatus(from, event)).toBe(to);
    expect(canMove(from, to)).toBe(true);
  });

  it("refuses every other status and event pair", () => {
    const allowed = new Set(ALLOWED.map(([from, event]) => `${from}|${event}`));
    for (const from of APPLICATION_STATUSES) {
      for (const event of APPLICATION_EVENTS) {
        if (allowed.has(`${from}|${event}`)) continue;
        expect(nextStatus(from, event), `${from} + ${event}`).toBeNull();
      }
    }
  });

  it("refuses every move that is not in the table", () => {
    const allowed = new Set(ALLOWED.map(([from, , to]) => `${from}|${to}`));
    for (const from of APPLICATION_STATUSES) {
      for (const to of APPLICATION_STATUSES) {
        if (allowed.has(`${from}|${to}`)) continue;
        expect(canMove(from, to), `${from} -> ${to}`).toBe(false);
      }
    }
  });

  it("approved and rejected are final", () => {
    for (const event of APPLICATION_EVENTS) {
      expect(nextStatus("approved", event)).toBeNull();
      expect(nextStatus("rejected", event)).toBeNull();
    }
  });

  it("an application is open until it is approved or rejected", () => {
    expect(APPLICATION_STATUSES.filter(isOpen)).toEqual(["awaiting_email", "under_review", "needs_info"]);
  });
});
