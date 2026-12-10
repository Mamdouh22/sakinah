import { describe, expect, it } from "vitest";
import { sessionIdFromAccessToken } from "@/lib/auth/session-id";
import { IDLE_LIMIT_MS, KEEP_SIGNED_IN_LIMIT_MS, TOUCH_INTERVAL_MS, isSessionValid, type SessionFacts } from "@/lib/auth/session-policy";

/** tasks.md T054: each row of the Sessions table in contracts/rate-limits-and-sessions.md, one second either side of every limit. */
const T0 = new Date("2026-12-10T08:00:00Z");
const HOUR = 3_600_000;
const SECOND = 1000;
const at = (ms: number) => new Date(T0.getTime() + ms);

const facts = (over: Partial<SessionFacts> = {}): SessionFacts => ({
  role: "client",
  keepSignedIn: false,
  createdAt: T0,
  lastSeenAt: T0,
  revokedAt: null,
  ...over,
});

describe("the numbers are those of the contract", () => {
  it("12 h idle, 8 h admin idle, 30 days ticked, 5 minute activity write", () => {
    expect(IDLE_LIMIT_MS.standard).toBe(12 * HOUR);
    expect(IDLE_LIMIT_MS.admin).toBe(8 * HOUR);
    expect(KEEP_SIGNED_IN_LIMIT_MS).toBe(30 * 24 * HOUR);
    expect(TOUCH_INTERVAL_MS).toBe(5 * 60_000);
  });
});

describe.each(["client", "professional"] as const)("%s, not ticked: 12 hours without activity", (role) => {
  it("is valid one second before the limit and ends at it", () => {
    expect(isSessionValid(facts({ role }), at(12 * HOUR - SECOND))).toBe(true);
    expect(isSessionValid(facts({ role }), at(12 * HOUR))).toBe(false);
    expect(isSessionValid(facts({ role }), at(12 * HOUR + SECOND))).toBe(false);
  });

  it("counts from the last activity, not from sign-in", () => {
    const seen = facts({ role, lastSeenAt: at(10 * HOUR) });
    expect(isSessionValid(seen, at(10 * HOUR + 12 * HOUR - SECOND))).toBe(true);
    expect(isSessionValid(seen, at(10 * HOUR + 12 * HOUR + SECOND))).toBe(false);
  });
});

describe.each(["client", "professional"] as const)("%s, ticked: 30 days after sign-in", (role) => {
  const ticked = (over: Partial<SessionFacts> = {}) => facts({ role, keepSignedIn: true, ...over });

  it("is valid one second before 30 days and ends at 30 days", () => {
    expect(isSessionValid(ticked(), at(KEEP_SIGNED_IN_LIMIT_MS - SECOND))).toBe(true);
    expect(isSessionValid(ticked(), at(KEEP_SIGNED_IN_LIMIT_MS))).toBe(false);
    expect(isSessionValid(ticked(), at(KEEP_SIGNED_IN_LIMIT_MS + SECOND))).toBe(false);
  });

  it("does not end after 12 hours without activity", () => {
    expect(isSessionValid(ticked(), at(13 * HOUR))).toBe(true);
    expect(isSessionValid(ticked(), at(29 * 24 * HOUR))).toBe(true);
  });

  it("counts from sign-in, however recent the last activity", () => {
    const recent = ticked({ lastSeenAt: at(KEEP_SIGNED_IN_LIMIT_MS - HOUR) });
    expect(isSessionValid(recent, at(KEEP_SIGNED_IN_LIMIT_MS + SECOND))).toBe(false);
  });
});

describe("admin: 8 hours without activity, tick box ignored", () => {
  it("is valid one second before 8 hours and ends at 8 hours", () => {
    expect(isSessionValid(facts({ role: "admin" }), at(8 * HOUR - SECOND))).toBe(true);
    expect(isSessionValid(facts({ role: "admin" }), at(8 * HOUR))).toBe(false);
    expect(isSessionValid(facts({ role: "admin" }), at(8 * HOUR + SECOND))).toBe(false);
  });

  it("ignores the tick box in both directions", () => {
    const ticked = facts({ role: "admin", keepSignedIn: true });
    expect(isSessionValid(ticked, at(8 * HOUR - SECOND))).toBe(true);
    expect(isSessionValid(ticked, at(8 * HOUR + SECOND))).toBe(false); // not 30 days, not 12 hours
    expect(isSessionValid(ticked, at(9 * HOUR))).toBe(false);
  });

  it("counts from the last activity", () => {
    const seen = facts({ role: "admin", lastSeenAt: at(6 * HOUR) });
    expect(isSessionValid(seen, at(6 * HOUR + 8 * HOUR - SECOND))).toBe(true);
    expect(isSessionValid(seen, at(6 * HOUR + 8 * HOUR))).toBe(false);
  });
});

describe("revoked", () => {
  it.each(["client", "professional", "admin"] as const)("a revoked %s session is never valid, even fresh", (role) => {
    expect(isSessionValid(facts({ role, revokedAt: T0 }), T0)).toBe(false);
    expect(isSessionValid(facts({ role, keepSignedIn: true, revokedAt: at(SECOND) }), at(2 * SECOND))).toBe(false);
  });
});

describe("the session id in an access token", () => {
  const token = (claims: object) => `x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.y`;

  it("reads the session_id claim", () => {
    const id = "3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b";
    expect(sessionIdFromAccessToken(token({ session_id: id }))).toBe(id);
  });

  it("returns null for anything else", () => {
    expect(sessionIdFromAccessToken(undefined)).toBeNull();
    expect(sessionIdFromAccessToken("")).toBeNull();
    expect(sessionIdFromAccessToken("not-a-token")).toBeNull();
    expect(sessionIdFromAccessToken(token({ sub: "x" }))).toBeNull();
    expect(sessionIdFromAccessToken(token({ session_id: "'; drop table" }))).toBeNull();
    expect(sessionIdFromAccessToken("x.%%%.y")).toBeNull();
  });
});
