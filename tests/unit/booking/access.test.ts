import { describe, it, expect, vi, beforeEach } from "vitest";
import { newCapability, capabilityHash, ownsAttempt, ownsSummary, capabilityCookieOptions, bookingInstant, confirmedBookingEntitlement } from "@/lib/booking/access";
const mocks = vi.hoisted(() => ({ state: vi.fn(), user: vi.fn(), database: vi.fn(), cookie: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ getAccountState: mocks.state }));
vi.mock("@/lib/auth/supabase", () => ({ serverClient: async () => ({ auth: { getUser: mocks.user } }) }));
vi.mock("@/lib/db/client", () => ({ db: mocks.database }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: mocks.cookie }) }));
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

describe("Stage 4B offline replay authority after sign-in", () => {
  it("retains only the exact guest attempt capability after verified sign-in and attachment", async () => {
    const secret = newCapability(), hash = capabilityHash(secret)!;
    mocks.state.mockResolvedValue({ kind: "ok", account: { id: "owner", role: "client" } });
    mocks.user.mockResolvedValue({ data: { user: { id: "owner", email_confirmed_at: "yes" } } });
    mocks.cookie.mockReturnValue({ value: secret });
    let row = { capabilityHash: hash, initiatingClientAccountId: null as string | null };
    mocks.database.mockReturnValue({ select: () => ({ from: () => ({ where: async () => [row] }) }) });
    const input = { attemptId: "11111111-1111-4111-8111-111111111111" };
    expect((await bookingContext("en", input))?.authority).toEqual({ kind: "guest", capabilityHash: hash });
    row = { ...row, initiatingClientAccountId: "owner" };
    expect((await bookingContext("en", input))?.authority).toEqual({ kind: "client", accountId: "owner", verified: true });
    row = { capabilityHash: "foreign", initiatingClientAccountId: null };
    expect((await bookingContext("en", input))?.authority).toEqual({ kind: "client", accountId: "owner", verified: true });
    mocks.user.mockResolvedValue({ data: { user: { id: "owner", email_confirmed_at: null } } });
    expect(await bookingContext("en", input)).toBeNull();
    mocks.cookie.mockReset();
  });
});

describe("Stage 5 offline confirmed entitlement", () => {
  it("retains the confirmed link/time/status under false visibility and billing flags, for exact entitled identities only", () => {
    const attempt = {capabilityHash:"original-capability",initiatingClientAccountId:null};
    const booking = {clientAccountId:null as string|null,professionalId:"professional",status:"confirmed",sessionStartsAtSnapshot:new Date("2026-10-30T12:00:00Z"),sessionLink:"https://meet.example.test/private",publicVisible:false,billingBlocked:true};
    const expected = {status:"confirmed",startsAt:booking.sessionStartsAtSnapshot,sessionLink:booking.sessionLink};
    expect(confirmedBookingEntitlement(booking,attempt,{kind:"guest",capabilityHash:attempt.capabilityHash})).toEqual(expected);
    expect(confirmedBookingEntitlement(booking,attempt,{kind:"professional",accountId:"professional",verified:true})).toEqual(expected);
    expect(confirmedBookingEntitlement(booking,attempt,{kind:"guest",capabilityHash:"foreign"})).toBeNull();
    expect(confirmedBookingEntitlement({...booking,clientAccountId:"client"},attempt,{kind:"client",accountId:"client",verified:true})).toEqual(expected);
    expect(confirmedBookingEntitlement({...booking,clientAccountId:"client"},attempt,{kind:"client",accountId:"foreign",verified:true})).toBeNull();
    expect(confirmedBookingEntitlement({...booking,status:"review"},attempt,{kind:"guest",capabilityHash:attempt.capabilityHash})).toBeNull();
    expect(confirmedBookingEntitlement(booking,attempt,{kind:"professional",accountId:"foreign",verified:true})).toBeNull();
  });
});
