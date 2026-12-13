import { describe, expect, it } from "vitest";
import { hasVerificationBadge, type BadgeState } from "@/lib/onboarding/badge";

// FR-022a, FR-022b. The badge is worked out from current state and is never stored.
const verified: BadgeState = { licenceNumber: "PSY-12345", licenceCheck: true, suspendedAt: null, licenceRevokedAt: null };

describe("hasVerificationBadge", () => {
  it("is true with a licence number, the approving licence check, no suspension and no revocation", () => {
    expect(hasVerificationBadge(verified)).toBe(true);
  });
  it.each([null, "", "   "])("is false when the licence number is %j", (licenceNumber) => {
    expect(hasVerificationBadge({ ...verified, licenceNumber })).toBe(false);
  });
  it("is false when the licence check was not ticked", () => {
    expect(hasVerificationBadge({ ...verified, licenceCheck: false })).toBe(false);
  });
  it("is false when the licence check is null (no number was entered at review)", () => {
    expect(hasVerificationBadge({ ...verified, licenceCheck: null })).toBe(false);
  });
  it("is false when suspended", () => {
    expect(hasVerificationBadge({ ...verified, suspendedAt: new Date("2026-12-13T10:00:00Z") })).toBe(false);
  });
  it("is false when the licence is revoked", () => {
    expect(hasVerificationBadge({ ...verified, licenceRevokedAt: new Date("2026-12-13T10:00:00Z") })).toBe(false);
  });
});
