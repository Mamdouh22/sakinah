import { describe, it, expect, vi, beforeEach } from "vitest";
import { newCapability, capabilityHash, ownsAttempt, ownsSummary, capabilityCookieOptions, bookingInstant } from "@/lib/booking/access";
const mocks = vi.hoisted(() => ({ state: vi.fn(), user: vi.fn(), database: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ getAccountState: mocks.state }));
vi.mock("@/lib/auth/supabase", () => ({ serverClient: async () => ({ auth: { getUser: mocks.user } }) }));
vi.mock("@/lib/db/client", () => ({ db: mocks.database }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));
import { bookingContext } from "@/lib/booking/context";

describe("Stage 4A offline access boundaries", () => {
  beforeEach(() => { vi.clearAllMocks(); });
  it("uses random private capabilities, hashed evidence and secure cookie transport", () => {
    const secret = newCapability(), hash = capabilityHash(secret)!;
    expect(secret).toHaveLength(64); expect(hash).toHaveLength(64); expect(hash).not.toBe(secret);
    expect(newCapability()).not.toBe(secret); expect(capabilityHash("contact@example.test")).toBeNull();
    expect(capabilityCookieOptions).toEqual({ httpOnly: true, secure: true, sameSite: "lax", path: "/" });
    const attempt = { capabilityHash: hash, initiatingClientAccountId: null };
    expect(ownsAttempt(attempt, { kind: "guest", capabilityHash: hash })).toBe(true);
    expect(ownsAttempt(attempt, { kind: "guest", capabilityHash: "bad" })).toBe(false);
    expect(ownsAttempt({ ...attempt, initiatingClientAccountId: "owner" }, { kind: "guest", capabilityHash: hash })).toBe(false);
    expect(ownsAttempt({ ...attempt, initiatingClientAccountId: "owner" }, { kind: "client", accountId: "other", verified: true })).toBe(false);
    expect(ownsSummary({ clientAccountId: "owner" }, attempt, { kind: "guest", capabilityHash: hash })).toBe(false);
  });
  it("requires explicit zones and normalizes offsets to UTC", () => {
    expect(bookingInstant("2027-01-12T14:00:00+02:00")).toBe("2027-01-12T12:00:00.000Z");
    for (const value of ["2027-01-12T12:00:00", "tomorrow", "2027-99-99T12:00:00Z", null, 1]) expect(bookingInstant(value)).toBeNull();
  });
  it.each(["professional", "admin", "applicant", "rejected"])("denies %s before database or provider access", async (role) => {
    mocks.state.mockResolvedValue({ kind: "ok", account: { id: "owner", role } });
    expect(await bookingContext("en", { newHash: "synthetic" })).toBeNull();
    expect(mocks.database).not.toHaveBeenCalled(); expect(mocks.user).not.toHaveBeenCalled();
  });
  it("rejects unverified, wrong-user and expired sessions without guest fallback", async () => {
    mocks.state.mockResolvedValue({ kind: "ok", account: { id: "owner", role: "client" } });
    for (const user of [{ id: "owner", email_confirmed_at: null }, { id: "other", email_confirmed_at: "yes" }]) {
      mocks.user.mockResolvedValue({ data: { user } });
      expect(await bookingContext("en", { newHash: "synthetic" })).toBeNull();
    }
    mocks.state.mockResolvedValue({ kind: "expired" });
    expect(await bookingContext("en", { newHash: "synthetic" })).toBeNull();
    expect(mocks.database).not.toHaveBeenCalled();
  });
  it("resolves a verified client only from the current server session", async () => {
    mocks.state.mockResolvedValue({ kind: "ok", account: { id: "owner", role: "client" } });
    mocks.user.mockResolvedValue({ data: { user: { id: "owner", email_confirmed_at: "yes" } } });
    const result = await bookingContext("en", {});
    expect(result?.authority).toEqual({ kind: "client", accountId: "owner", verified: true });
    expect(result?.releaseReady).toBe(false);
  });
});
