import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { appSessions, profiles, rateLimits } from "@/lib/db/schema";
import { RESERVED_EMAIL, signInCore, type SignInAuth, type SignInDeps } from "@/lib/auth/sign-in";
import { identifierKey, originKey } from "@/lib/rate-limit/keys";
import { getState } from "@/lib/rate-limit/store";
import type { Role } from "@/lib/auth/roles";
import { createTestDb, type TestDb } from "../db/harness";

/**
 * Sign-in core (tasks.md T055): fake auth service, in-process database. Nothing here contacts Supabase.
 * The 600 ms floor is passed as 0 except in the one test that checks it.
 */
let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

const T0 = new Date("2026-12-10T10:00:00Z");
const SECRET = "test-secret-not-real";
const ORIGIN = "203.0.113.5";
const MIN = 60_000;

type Seeded = { id: string; email: string; mobile: string; password: string; sessionId: string; confirmed: boolean; role: Role };
type World = { accounts: Map<string, Seeded>; calls: { email: string; password: string }[]; commits: string[]; discards: number; clock: { now: Date } };

function world(): World {
  return { accounts: new Map(), calls: [], commits: [], discards: 0, clock: { now: T0 } };
}
let w: World;

let counter = 0;
async function account(over: Partial<Seeded> & { withProfile?: boolean } = {}): Promise<Seeded> {
  counter += 1;
  const email = over.email ?? `person${counter}@example.test`;
  const id = await t.createAuthUser(email);
  const seeded: Seeded = {
    id,
    email,
    mobile: over.mobile ?? `+2010123${String(10000 + counter).slice(-5)}`,
    password: over.password ?? "Secret123",
    sessionId: `00000000-0000-4000-8000-${String(counter).padStart(12, "0")}`,
    confirmed: over.confirmed ?? true,
    role: over.role ?? "client",
  };
  if (over.withProfile !== false) {
    await t.db.insert(profiles).values({ id, fullName: "Mona Ali", email, mobile: seeded.mobile, role: seeded.role, preferredLanguage: "ar", termsAcceptedAt: T0 });
  }
  w.accounts.set(email, seeded);
  return seeded;
}

const auth: SignInAuth = {
  async signIn(email, password) {
    w.calls.push({ email, password });
    const found = w.accounts.get(email);
    // Like Supabase: a wrong password is `invalid` for an unknown, an unconfirmed and a confirmed account alike.
    if (!found || found.password !== password) return { ok: false, reason: "invalid" };
    if (!found.confirmed) return { ok: false, reason: "unconfirmed" };
    return {
      ok: true,
      userId: found.id,
      sessionId: found.sessionId,
      commit: (mode) => void w.commits.push(mode),
      discard: async () => void (w.discards += 1),
    };
  },
};

function deps(over: Partial<SignInDeps> = {}): SignInDeps {
  return { db: t.db, hmacSecret: SECRET, now: () => w.clock.now, originAddress: ORIGIN, auth, floorMs: 0, ...over };
}

const attempt = (input: Record<string, unknown>, over: Partial<SignInDeps> = {}) => signInCore(deps(over), { locale: "en", ...input });

beforeEach(async () => {
  w = world();
  await t.pg.exec("DELETE FROM auth.users");
  await t.db.delete(rateLimits);
});

describe("neutral failures (FR-015)", () => {
  it("gives the same result for a wrong password, an unknown email and an unknown mobile, naming no field", async () => {
    const a = await account();
    const wrongPassword = await attempt({ identifier: a.email, password: "Wrong1234" });
    const unknownEmail = await attempt({ identifier: "nobody@example.test", password: "Wrong1234" });
    const unknownMobile = await attempt({ identifier: "01099998888", password: "Wrong1234" });
    expect(wrongPassword).toEqual({ ok: false, code: "auth.invalidCredentials" });
    expect(unknownEmail).toEqual(wrongPassword);
    expect(unknownMobile).toEqual(wrongPassword);
    expect(JSON.stringify([wrongPassword, unknownEmail, unknownMobile])).not.toMatch(/fieldErrors|identifier|password":|email/);
  });

  it("runs an unknown identifier against the reserved address, never against a real one", async () => {
    await account();
    await attempt({ identifier: "nobody@example.test", password: "Wrong1234" });
    await attempt({ identifier: "01099998888", password: "Wrong1234" });
    expect(w.calls.map((c) => c.email)).toEqual(["nobody@example.test", RESERVED_EMAIL]);
  });

  it("a wrong password for an unconfirmed account looks like any other wrong password", async () => {
    const a = await account({ confirmed: false });
    expect(await attempt({ identifier: a.email, password: "Wrong1234" })).toEqual({ ok: false, code: "auth.invalidCredentials" });
  });

  it("never returns what was typed", async () => {
    const a = await account();
    const results = [
      await attempt({ identifier: a.email, password: "Typed-Secret-77" }),
      await attempt({ identifier: "", password: "Typed-Secret-77" }),
      await attempt({ identifier: a.email, password: "" }),
    ];
    expect(JSON.stringify(results)).not.toContain("Typed-Secret-77");
    expect(JSON.stringify(results)).not.toContain(a.email);
  });
});

describe("unconfirmed accounts", () => {
  it("shows 'email not confirmed' only after the correct password", async () => {
    const a = await account({ confirmed: false });
    expect(await attempt({ identifier: a.email, password: a.password })).toEqual({ ok: false, code: "auth.emailNotConfirmed" });
    expect(w.commits).toEqual([]); // no cookie, no session
    expect(await t.db.select().from(appSessions)).toHaveLength(0);
  });

  it("is not counted as a failure, however often it happens", async () => {
    const a = await account({ confirmed: false });
    for (let i = 0; i < 8; i++) expect(await attempt({ identifier: a.email, password: a.password })).toEqual({ ok: false, code: "auth.emailNotConfirmed" });
    expect(await t.db.select().from(rateLimits)).toHaveLength(0);
  });
});

describe("the pause (FR-016)", () => {
  it("the 5th failure for an identifier pauses for 15 minutes", async () => {
    const a = await account();
    for (let i = 0; i < 4; i++) expect(await attempt({ identifier: a.email, password: "Wrong1234" })).toEqual({ ok: false, code: "auth.invalidCredentials" });
    expect(await attempt({ identifier: a.email, password: "Wrong1234" })).toEqual({ ok: false, code: "auth.paused", retryInMinutes: 15 });
  });

  it("refuses a correct password during the pause, and the auth service is not called", async () => {
    const a = await account();
    for (let i = 0; i < 5; i++) await attempt({ identifier: a.email, password: "Wrong1234" });
    w.calls.length = 0;
    const result = await attempt({ identifier: a.email, password: a.password });
    expect(result).toMatchObject({ ok: false, code: "auth.paused" });
    expect(w.calls).toHaveLength(0);
    expect(w.commits).toEqual([]);
  });

  it("an unknown identifier is blocked the same way, with the same message", async () => {
    const known = await account();
    for (let i = 0; i < 5; i++) await attempt({ identifier: known.email, password: "Wrong1234" });
    const knownBlocked = await attempt({ identifier: known.email, password: "Wrong1234" });
    for (let i = 0; i < 4; i++) await attempt({ identifier: "ghost@example.test", password: "Wrong1234" }, { originAddress: "198.51.100.9" });
    const fifth = await attempt({ identifier: "ghost@example.test", password: "Wrong1234" }, { originAddress: "198.51.100.9" });
    expect(fifth).toEqual(knownBlocked);
    w.calls.length = 0;
    expect(await attempt({ identifier: "ghost@example.test", password: "Wrong1234" }, { originAddress: "198.51.100.9" })).toEqual(knownBlocked);
    expect(w.calls).toHaveLength(0);
  });

  it("is a pause for the identifier however it is typed: email in capitals, mobile in any form", async () => {
    const a = await account({ mobile: "+201012340001" });
    for (const typed of ["01012340001", "+201012340001", "٠١٠١٢٣٤٠٠٠١", "01012340001", "0101 234 0001"]) await attempt({ identifier: typed, password: "Wrong1234" });
    expect(await attempt({ identifier: "010-1234-0001", password: a.password })).toMatchObject({ code: "auth.paused" });
  });

  it("ends 15 minutes after it started", async () => {
    const a = await account();
    for (let i = 0; i < 5; i++) await attempt({ identifier: a.email, password: "Wrong1234" });
    w.clock.now = new Date(T0.getTime() + 15 * MIN - 1000);
    expect(await attempt({ identifier: a.email, password: a.password })).toMatchObject({ code: "auth.paused" });
    w.clock.now = new Date(T0.getTime() + 15 * MIN);
    expect(await attempt({ identifier: a.email, password: a.password })).toMatchObject({ ok: true });
  });

  it("names the time left, rounded up to whole minutes", async () => {
    const a = await account();
    for (let i = 0; i < 5; i++) await attempt({ identifier: a.email, password: "Wrong1234" });
    w.clock.now = new Date(T0.getTime() + 10 * MIN + 1000);
    expect(await attempt({ identifier: a.email, password: "Wrong1234" })).toEqual({ ok: false, code: "auth.paused", retryInMinutes: 5 });
  });

  it("an origin is paused after 20 failures, whichever identifiers were tried", async () => {
    const a = await account();
    for (let i = 0; i < 19; i++) await attempt({ identifier: `ghost${i}@example.test`, password: "Wrong1234" });
    expect(await attempt({ identifier: "ghost19@example.test", password: "Wrong1234" })).toEqual({ ok: false, code: "auth.paused", retryInMinutes: 15 });
    // a fresh identifier and the correct password, from the same origin, still paused
    expect(await attempt({ identifier: a.email, password: a.password })).toMatchObject({ code: "auth.paused" });
    // another origin is not
    expect(await attempt({ identifier: a.email, password: a.password }, { originAddress: "198.51.100.77" })).toMatchObject({ ok: true });
  });

  it("input that fails validation is not counted", async () => {
    for (let i = 0; i < 10; i++) {
      expect(await attempt({ identifier: "not an identifier", password: "x" })).toMatchObject({ ok: false, code: "invalid" });
      expect(await attempt({ identifier: "", password: "" })).toMatchObject({ ok: false, code: "invalid" });
    }
    expect(await t.db.select().from(rateLimits)).toHaveLength(0);
    expect(w.calls).toHaveLength(0);
  });
});

describe("validation", () => {
  it("names the identifier and password fields with codes only", async () => {
    expect(await attempt({ identifier: "", password: "" })).toEqual({ ok: false, code: "invalid", fieldErrors: { identifier: "required", password: "required" } });
    expect(await attempt({ identifier: "abc", password: "x" })).toEqual({ ok: false, code: "invalid", fieldErrors: { identifier: "loginIdentifier.invalid" } });
  });

  it("does not judge the strength of an old password", async () => {
    const a = await account({ password: "abc" });
    expect(await attempt({ identifier: a.email, password: "abc" })).toMatchObject({ ok: true });
  });
});

describe("finding the account", () => {
  it("every mobile form reaches the same account", async () => {
    const a = await account({ mobile: "+201012345678" });
    for (const typed of ["01012345678", "+201012345678", "+20 101 234 5678", "٠١٠١٢٣٤٥٦٧٨", "۰۱۰۱۲۳۴۵۶۷۸", " 0101 234 5678 "]) {
      w.calls.length = 0;
      const result = await attempt({ identifier: typed, password: a.password });
      expect(result, typed).toMatchObject({ ok: true });
      expect(w.calls).toEqual([{ email: a.email, password: a.password }]);
    }
  });

  it("an email is matched whatever its case", async () => {
    const a = await account({ email: "mona@example.test" });
    expect(await attempt({ identifier: "  MONA@Example.TEST ", password: a.password })).toMatchObject({ ok: true });
  });

  it("a password typed with Arabic-Indic or Eastern Arabic-Indic digits reaches the auth service as the Western-typed form (FR-003a)", async () => {
    const a = await account({ password: "Secret123" });
    for (const typed of ["Secret١٢٣", "Secret۱۲۳", "Secret123"]) {
      w.calls.length = 0;
      expect(await attempt({ identifier: a.email, password: typed })).toMatchObject({ ok: true });
      expect(w.calls).toEqual([{ email: a.email, password: "Secret123" }]);
    }
  });

  it("a login with no profile is refused like wrong details, counted, and its session is dropped", async () => {
    const a = await account({ withProfile: false });
    expect(await attempt({ identifier: a.email, password: a.password })).toEqual({ ok: false, code: "auth.invalidCredentials" });
    expect(w.discards).toBe(1);
    expect(w.commits).toEqual([]);
    expect((await getState(t.db, "signin_identifier", identifierKey(SECRET, a.email)))?.failures).toBe(1);
  });
});

describe("success", () => {
  it("writes the session row from the auth session id and commits the cookies after the role is known", async () => {
    const a = await account();
    const result = await attempt({ identifier: a.email, password: a.password, keepSignedIn: true });
    expect(result).toEqual({ ok: true, role: "client", path: "/client/next-session" });
    expect(w.commits).toEqual(["keep"]);
    const [row] = await t.db.select().from(appSessions);
    expect(row).toMatchObject({ id: a.sessionId, accountId: a.id, keepSignedIn: true, revokedAt: null });
    expect(row.createdAt.getTime()).toBe(T0.getTime());
    expect(row.lastSeenAt.getTime()).toBe(T0.getTime());
  });

  it("not ticked: a browser-session cookie and keepSignedIn false", async () => {
    const a = await account();
    await attempt({ identifier: a.email, password: a.password });
    await attempt({ identifier: a.email, password: a.password, keepSignedIn: false });
    expect(w.commits).toEqual(["session", "session"]);
    expect((await t.db.select().from(appSessions))[0].keepSignedIn).toBe(false);
  });

  it("the tick box is ignored for an admin: browser-session cookie, keepSignedIn false", async () => {
    const a = await account({ role: "admin" });
    const result = await attempt({ identifier: a.email, password: a.password, keepSignedIn: true });
    expect(result).toEqual({ ok: true, role: "admin", path: "/admin" });
    expect(w.commits).toEqual(["session"]);
    expect((await t.db.select().from(appSessions))[0].keepSignedIn).toBe(false);
  });

  it.each([
    ["client", "/client/next-session"],
    ["professional", "/pro/calendar"],
    ["admin", "/admin"],
  ] as const)("a %s lands in %s", async (role, path) => {
    const a = await account({ role });
    expect(await attempt({ identifier: a.email, password: a.password })).toEqual({ ok: true, role, path });
  });

  it("honours a next path of the person's own area and ignores any other", async () => {
    const client = await account();
    expect(await attempt({ identifier: client.email, password: client.password, next: "/en/client/history" })).toMatchObject({ path: "/en/client/history" });
    expect(await attempt({ identifier: client.email, password: client.password, next: "/admin" })).toMatchObject({ path: "/client/next-session" });
    expect(await attempt({ identifier: client.email, password: client.password, next: "//evil.example/client" })).toMatchObject({ path: "/client/next-session" });
    expect(await attempt({ identifier: client.email, password: client.password, next: "https://evil.example" })).toMatchObject({ path: "/client/next-session" });
  });

  it("clears both identifier keys of the account (email and mobile) but not the origin counter", async () => {
    const a = await account({ mobile: "+201012340002" });
    await attempt({ identifier: a.email, password: "Wrong1234" });
    await attempt({ identifier: a.email, password: "Wrong1234" });
    await attempt({ identifier: "01012340002", password: "Wrong1234" });
    await attempt({ identifier: "01012340002", password: "Wrong1234" });
    expect((await getState(t.db, "signin_identifier", identifierKey(SECRET, a.email)))?.failures).toBe(2);
    expect((await getState(t.db, "signin_identifier", identifierKey(SECRET, a.mobile)))?.failures).toBe(2);
    expect((await getState(t.db, "signin_origin", originKey(SECRET, ORIGIN)))?.failures).toBe(4);

    expect(await attempt({ identifier: a.email, password: a.password })).toMatchObject({ ok: true });

    expect(await getState(t.db, "signin_identifier", identifierKey(SECRET, a.email))).toBeNull();
    expect(await getState(t.db, "signin_identifier", identifierKey(SECRET, a.mobile))).toBeNull();
    expect((await getState(t.db, "signin_origin", originKey(SECRET, ORIGIN)))?.failures).toBe(4);
  });
});

describe("timing (rule 3)", () => {
  it("every outcome takes at least the floor, known or unknown, blocked or not", async () => {
    const a = await account();
    const floor = 80;
    const timed = async (input: Record<string, unknown>) => {
      const started = Date.now();
      await attempt(input, { floorMs: floor });
      return Date.now() - started;
    };
    expect(await timed({ identifier: a.email, password: "Wrong1234" })).toBeGreaterThanOrEqual(floor - 5);
    expect(await timed({ identifier: "ghost@example.test", password: "Wrong1234" })).toBeGreaterThanOrEqual(floor - 5);
    expect(await timed({ identifier: a.email, password: a.password })).toBeGreaterThanOrEqual(floor - 5);
    expect(await timed({ identifier: "", password: "" })).toBeGreaterThanOrEqual(floor - 5);
  });

  it("the real floor is 600 ms", async () => {
    const { RESPONSE_FLOOR_MS } = await import("@/lib/auth/timing");
    expect(RESPONSE_FLOOR_MS).toBe(600);
  });
});

describe("nothing sensitive in output", () => {
  it("does not log or print the password, and never calls console", async () => {
    const spies = (["log", "error", "warn", "info"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    const a = await account();
    await attempt({ identifier: a.email, password: "Typed-Secret-77" });
    await attempt({ identifier: a.email, password: a.password });
    for (const spy of spies) {
      expect(JSON.stringify(spy.mock.calls)).not.toContain("Typed-Secret-77");
      spy.mockRestore();
    }
  });
});
