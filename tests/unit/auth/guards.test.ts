import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { appSessions, profiles } from "@/lib/db/schema";
import { decideAccess, resolveAccount, withLocalePrefix, type AccountState, type CurrentAccount } from "@/lib/auth/guard-rules";
import { landingPathFor } from "@/lib/auth/landing";
import { revokeAllForAccount, revokeSession } from "@/lib/auth/sessions";
import { AREA_SEGMENT } from "@/lib/auth/landing";
import type { Role } from "@/lib/auth/roles";
import { createTestDb, type TestDb } from "../db/harness";
import { eq } from "drizzle-orm";

/** tasks.md T056: the role-by-area matrix, the redirects, and the session rules applied by the guard. */
const ROLES: Role[] = ["client", "applicant", "rejected", "professional", "admin"];
// Four areas. The application area is open to two statuses, the other three to one role each (slice 003 amendment).
const AREAS: { allowed: Role[]; path: string }[] = [
  { allowed: ["client"], path: "/client/history" },
  { allowed: ["professional"], path: "/pro/bookings" },
  { allowed: ["admin"], path: "/admin" },
  { allowed: ["applicant", "rejected"], path: "/application" },
];

const account = (role: Role): CurrentAccount => ({ id: "11111111-1111-4111-8111-111111111111", fullName: "Mona Ali", role, sessionId: "22222222-2222-4222-8222-222222222222" });
const ok = (role: Role): AccountState => ({ kind: "ok", account: account(role) });

describe("role by area matrix", () => {
  for (const person of ROLES) {
    for (const area of AREAS) {
      const own = area.allowed.includes(person);
      it(`${person} opening ${area.path}: ${own ? "allowed" : "sent to their own landing path"}`, () => {
        const decision = decideAccess(ok(person), area.allowed, area.path, "ar");
        if (own) expect(decision).toEqual({ action: "allow", account: account(person) });
        else expect(decision).toEqual({ action: "redirect", pathname: landingPathFor(person) });
      });
    }
  }

  it("lands each role in its own area", () => {
    expect(landingPathFor("client")).toBe("/client/next-session");
    expect(landingPathFor("professional")).toBe("/pro/calendar");
    expect(landingPathFor("admin")).toBe("/admin");
    expect(landingPathFor("applicant")).toBe("/application");
    expect(landingPathFor("rejected")).toBe("/application");
    for (const role of ROLES) expect(landingPathFor(role).startsWith(`/${AREA_SEGMENT[role]}`)).toBe(true);
  });

  it("a refused role gets no query and no error page that names the other area", () => {
    const decision = decideAccess(ok("client"), ["admin"], "/admin", "en");
    expect(decision).toEqual({ action: "redirect", pathname: "/client/next-session" });
  });

  it("a page open to several roles lets each of them in", () => {
    expect(decideAccess(ok("professional"), ["client", "professional"], "/x", "ar").action).toBe("allow");
    expect(decideAccess(ok("admin"), ["client", "professional"], "/x", "ar").action).toBe("redirect");
  });
});

describe("signed out and expired", () => {
  it("sends a signed-out visitor to sign-in with the page as next", () => {
    expect(decideAccess({ kind: "signedOut" }, ["client"], "/client/history", "ar")).toEqual({
      action: "redirect",
      pathname: "/sign-in",
      query: { next: "/client/history" },
    });
  });

  it("keeps the English prefix inside next", () => {
    expect(decideAccess({ kind: "signedOut" }, ["professional"], "/pro/bookings", "en")).toEqual({
      action: "redirect",
      pathname: "/sign-in",
      query: { next: "/en/pro/bookings" },
    });
  });

  it("sends a failed session to sign-in with the sessionExpired notice and the page as next", () => {
    expect(decideAccess({ kind: "expired" }, ["admin"], "/admin", "ar")).toEqual({
      action: "redirect",
      pathname: "/sign-in",
      query: { notice: "sessionExpired", next: "/admin" },
    });
  });

  it("withLocalePrefix: Arabic has none, English is /en, and nothing is doubled", () => {
    expect(withLocalePrefix("/client/history", "ar")).toBe("/client/history");
    expect(withLocalePrefix("/client/history", "en")).toBe("/en/client/history");
    expect(withLocalePrefix("/en/client/history", "en")).toBe("/en/client/history");
    expect(withLocalePrefix("/", "en")).toBe("/en");
  });
});

describe("the guard applies the session rules to a verified login", () => {
  let t: TestDb;
  beforeAll(async () => {
    t = await createTestDb();
  });
  afterAll(async () => {
    await t.close();
  });
  beforeEach(async () => {
    await t.pg.exec("DELETE FROM auth.users");
  });

  const T0 = new Date("2026-12-10T08:00:00Z");
  const HOUR = 3_600_000;
  const SESSION_ID = "33333333-3333-4333-8333-333333333333";

  async function seed(role: Role, keepSignedIn = false, mobile = "+201012345678") {
    const id = await t.createAuthUser(`${role}-${mobile}@example.test`);
    await t.db.insert(profiles).values({
      id,
      fullName: "Mona Ali",
      email: `${role}-${mobile}@example.test`,
      mobile,
      role,
      preferredLanguage: "ar",
      termsAcceptedAt: T0,
    });
    await t.db.insert(appSessions).values({ id: SESSION_ID, accountId: id, keepSignedIn, createdAt: T0, lastSeenAt: T0 });
    return id;
  }

  const row = async () => (await t.db.select().from(appSessions).where(eq(appSessions.id, SESSION_ID)))[0];

  it("a nobody is signedOut", async () => {
    expect(await resolveAccount(t.db, T0, null)).toEqual({ kind: "signedOut" });
  });

  it("a live session is ok and returns the person", async () => {
    const id = await seed("client");
    const state = await resolveAccount(t.db, new Date(T0.getTime() + HOUR), { userId: id, sessionId: SESSION_ID });
    expect(state).toEqual({ kind: "ok", account: { id, fullName: "Mona Ali", role: "client", sessionId: SESSION_ID } });
  });

  it("writes last_seen_at only when it is more than 5 minutes old", async () => {
    const id = await seed("client");
    await resolveAccount(t.db, new Date(T0.getTime() + 4 * 60_000), { userId: id, sessionId: SESSION_ID });
    expect((await row()).lastSeenAt.getTime()).toBe(T0.getTime());
    const later = new Date(T0.getTime() + 6 * 60_000);
    await resolveAccount(t.db, later, { userId: id, sessionId: SESSION_ID });
    expect((await row()).lastSeenAt.getTime()).toBe(later.getTime());
  });

  it("activity keeps an unticked session alive past 12 hours from sign-in", async () => {
    const id = await seed("client");
    for (let h = 1; h <= 30; h += 6) {
      const state = await resolveAccount(t.db, new Date(T0.getTime() + h * HOUR), { userId: id, sessionId: SESSION_ID });
      expect(state.kind).toBe("ok");
    }
  });

  it("sessionExpired: an unticked session idle for 12 hours is revoked", async () => {
    const id = await seed("client");
    const state = await resolveAccount(t.db, new Date(T0.getTime() + 12 * HOUR), { userId: id, sessionId: SESSION_ID });
    expect(state).toEqual({ kind: "expired" });
    expect((await row()).revokedAt).not.toBeNull();
    // and stays dead even if asked again a moment later
    expect(await resolveAccount(t.db, new Date(T0.getTime() + 12 * HOUR + 1000), { userId: id, sessionId: SESSION_ID })).toEqual({ kind: "expired" });
  });

  it("sessionExpired: an admin idle for 8 hours is revoked, even with the tick box set", async () => {
    const id = await seed("admin", true);
    expect((await resolveAccount(t.db, new Date(T0.getTime() + 8 * HOUR - 1000), { userId: id, sessionId: SESSION_ID })).kind).toBe("ok");
    const state = await resolveAccount(t.db, new Date(T0.getTime() + 16 * HOUR), { userId: id, sessionId: SESSION_ID });
    expect(state).toEqual({ kind: "expired" });
  });

  it("sessionExpired: a ticked session ends after 30 days", async () => {
    const id = await seed("professional", true);
    expect((await resolveAccount(t.db, new Date(T0.getTime() + 29 * 24 * HOUR), { userId: id, sessionId: SESSION_ID })).kind).toBe("ok");
    expect(await resolveAccount(t.db, new Date(T0.getTime() + 30 * 24 * HOUR), { userId: id, sessionId: SESSION_ID })).toEqual({ kind: "expired" });
  });

  it("a revoked session (sign-out) is expired at once", async () => {
    const id = await seed("client");
    await revokeSession(t.db, SESSION_ID, T0);
    expect(await resolveAccount(t.db, T0, { userId: id, sessionId: SESSION_ID })).toEqual({ kind: "expired" });
  });

  it("revoking all sessions of an account ends every one of them", async () => {
    const id = await seed("client");
    await revokeAllForAccount(t.db, id, T0);
    expect(await resolveAccount(t.db, T0, { userId: id, sessionId: SESSION_ID })).toEqual({ kind: "expired" });
  });

  it("a verified Supabase login with no session row of ours is not a session", async () => {
    const id = await seed("client");
    const state = await resolveAccount(t.db, T0, { userId: id, sessionId: "44444444-4444-4444-8444-444444444444" });
    expect(state).toEqual({ kind: "expired" });
  });

  it("a session row that belongs to another account is not accepted", async () => {
    await seed("client");
    const other = await t.createAuthUser("other@example.test");
    await t.db.insert(profiles).values({ id: other, fullName: "Other Person", email: "other@example.test", mobile: "+201112345678", role: "client", preferredLanguage: "ar", termsAcceptedAt: T0 });
    expect(await resolveAccount(t.db, T0, { userId: other, sessionId: SESSION_ID })).toEqual({ kind: "expired" });
    expect((await row()).revokedAt).toBeNull(); // the other account's own session is left alone
  });
});
