import { describe, expect, it } from "vitest";
import { landingPathFor } from "@/lib/auth/landing";
import { safeNextPath } from "@/lib/auth/redirects";

describe("landingPathFor", () => {
  it("gives each role its landing path", () => {
    expect(landingPathFor("client")).toBe("/client/next-session");
    expect(landingPathFor("professional")).toBe("/pro/calendar");
    expect(landingPathFor("admin")).toBe("/admin");
    expect(landingPathFor("applicant")).toBe("/application");
    expect(landingPathFor("rejected")).toBe("/application");
  });
});

describe("safeNextPath: applicant and rejected accounts (slice 003 amendment)", () => {
  it.each([
    ["applicant", "/application"],
    ["applicant", "/application/update"],
    ["applicant", "/en/application"],
    ["rejected", "/application"],
    ["rejected", "/application/reapply"],
    ["rejected", "/en/application/reapply"],
  ] as const)("%s may return to %s", (role, next) => {
    expect(safeNextPath(next, role)).toBe(next);
  });

  it.each(["applicant", "rejected"] as const)("%s is never sent into another area", (role) => {
    for (const next of ["/pro/calendar", "/client/history", "/admin", "/en/admin/applications"]) {
      expect(safeNextPath(next, role)).toBe("/application");
    }
  });

  it.each(["client", "professional", "admin"] as const)("%s cannot use a next inside /application", (role) => {
    expect(safeNextPath("/application", role)).toBe(landingPathFor(role));
    expect(safeNextPath("/en/application/update", role)).toBe(landingPathFor(role));
  });
});

describe("safeNextPath: allowed paths", () => {
  it.each([
    ["client", "/client/history"],
    ["client", "/client"],
    ["client", "/client/favorites?tab=1"],
    ["client", "/en/client/history"],
    ["professional", "/pro/bookings"],
    ["professional", "/en/pro/billing"],
    ["admin", "/admin"],
    ["admin", "/admin/anything"],
  ] as const)("%s may return to %s", (role, next) => {
    expect(safeNextPath(next, role)).toBe(next);
  });
});

describe("safeNextPath: other areas and unknown paths go to the landing path", () => {
  it("never sends a role into another role's area", () => {
    expect(safeNextPath("/pro/calendar", "client")).toBe("/client/next-session");
    expect(safeNextPath("/admin", "client")).toBe("/client/next-session");
    expect(safeNextPath("/client/history", "professional")).toBe("/pro/calendar");
    expect(safeNextPath("/admin", "professional")).toBe("/pro/calendar");
    expect(safeNextPath("/client/history", "admin")).toBe("/admin");
    expect(safeNextPath("/en/pro/bookings", "admin")).toBe("/admin");
  });

  it.each(["/", "/sign-in", "/gallery", "/clientx", "/client-area", "/administrator", "/proxy", "/ar/client/history", "/EN/client/history", "client/history"])(
    "ignores %s",
    (next) => expect(safeNextPath(next, "client")).toBe("/client/next-session"),
  );

  it("uses the landing path when there is no next", () => {
    for (const next of [undefined, null, ""]) expect(safeNextPath(next, "professional")).toBe("/pro/calendar");
  });
});

describe("safeNextPath: odd and hostile paths", () => {
  const hostile = [
    "//evil.example",
    "//evil.example/client/history",
    "/\\evil.example",
    "/client\\history",
    "\\\\evil.example",
    "https://evil.example/client/history",
    "http://localhost:3000/client/history",
    "javascript:alert(1)",
    "/javascript:alert(1)",
    "data:text/html,hi",
    "/client//history",
    "/client/history//",
    "/client/../pro/calendar",
    "/client/./history",
    "/client/%2e%2e/pro/calendar",
    "/client/%2E%2E/pro",
    "/%2e%2e/client",
    "/client%2f%2fevil.example",
    "/client/%5cevil",
    "/%5cevil.example",
    "/%2f%2fevil.example",
    "/client/history\n",
    "/client/history\r\nSet-Cookie: x=1",
    "/client/his tory",
    "/client/%0d%0a",
    "/client/%00",
    "/client/%25%32%65%25%32%65/pro",
    "/client?next=//evil.example",
    "/client?url=https://evil.example",
    "/client/%E0%A4%A",
    "/ client/history",
    "/" + String.fromCharCode(0x202e) + "client/history",
    "/client/history" + String.fromCharCode(0x2028),
  ];
  it.each(hostile)("rejects %j", (next) => {
    expect(safeNextPath(next, "client")).toBe("/client/next-session");
  });

  it("rejects a very long path", () => {
    expect(safeNextPath("/client/" + "a".repeat(3000), "client")).toBe("/client/next-session");
  });

  it("always returns a path that starts with one slash and has no double slash, whatever the input", () => {
    const samples = [...hostile, "/client/ok", "/en/client/ok", "?", "#", "/", "///", "/client#a//b"];
    for (const role of ["client", "professional", "admin"] as const) {
      for (const s of samples) {
        const out = safeNextPath(s, role);
        expect(out.startsWith("/")).toBe(true);
        expect(out.startsWith("//")).toBe(false);
        expect(out.includes("\\")).toBe(false);
        expect(out.includes("//")).toBe(false);
      }
    }
  });
});
