import { describe, expect, it } from "vitest";
import { ROLES } from "@/lib/auth/roles";
import { canShowAvailabilityToClients } from "@/lib/availability/visibility";

// contracts/visibility-check.md "Test", FR-020. Pure: no database. No suspension case, the input carries no such field yet.
describe("canShowAvailabilityToClients", () => {
  it("is true for a professional", () => expect(canShowAvailabilityToClients({ role: "professional" })).toBe(true));
  it.each(["applicant", "rejected", "client", "admin"] as const)("is false for %s", (role) => expect(canShowAvailabilityToClients({ role })).toBe(false));
  it("covers every role there is", () => {
    expect(ROLES.filter((role) => canShowAvailabilityToClients({ role }))).toEqual(["professional"]);
  });
});
