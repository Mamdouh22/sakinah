import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { findProfileByEmail } from "@/lib/auth/accounts";
import { completePasswordResetCore, checkResetToken, requestPasswordResetCore, type ResetDeps } from "@/lib/auth/password-reset";
import { createSession } from "@/lib/auth/sessions";
import { signUpCore } from "@/lib/auth/sign-up";
import { accountTokens, appSessions, rateLimits } from "@/lib/db/schema";
import { identifierKey } from "@/lib/rate-limit/keys";
import { recordEvent } from "@/lib/rate-limit/store";
import { createTestDb, type TestDb } from "../db/harness";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

const SECRET = "test-secret-not-real";
let clock = new Date("2026-12-10T10:00:00Z");
let origin = "203.0.113.1";
const queuedReset: { to: string; token: string; locale: string }[] = [];
const queuedChanged: { to: string; locale: string }[] = [];
const passwordsSet: { id: string; password: string }[] = [];
let setPasswordWorks = true;

function deps(): ResetDeps & { auth: { setPasswordAndConfirm: ReturnType<typeof vi.fn>; endAllSessions: ReturnType<typeof vi.fn> } } {
  return {
    db: t.db,
    hmacSecret: SECRET,
    now: () => clock,
    originAddress: origin,
    auth: {
      setPasswordAndConfirm: vi.fn(async (id: string, password: string) => {
        if (!setPasswordWorks) return false;
        passwordsSet.push({ id, password });
        await t.pg.query("UPDATE auth.users SET email_confirmed_at = now() WHERE id = $1", [id]);
        return true;
      }),
      endAllSessions: vi.fn(async () => {}),
    },
    queueReset: (m) => queuedReset.push(m),
    queueChanged: (m) => queuedChanged.push(m),
  };
}

async function signUp() {
  const result = await signUpCore(
    {
      db: t.db,
      hmacSecret: SECRET,
      now: () => clock,
      originAddress: "198.51.100.9",
      auth: { createUser: async (email) => ({ ok: true, id: await t.createAuthUser(email) }), deleteUser: async () => {} },
      queueConfirmation: () => {},
    },
    { fullName: "Mona Ali", email: "mona@example.test", mobile: "01012345678", password: "Secret123", passwordConfirm: "Secret123", acceptTerms: "on", locale: "ar" },
  );
  expect(result.ok).toBe(true);
  return (await findProfileByEmail(t.db, "mona@example.test"))!;
}

/** Asks for a link and returns the raw token that was queued for the email. */
async function requestLink(identifier = "mona@example.test") {
  queuedReset.length = 0;
  clock = new Date(clock.getTime() + 61_000);
  expect(await requestPasswordResetCore(deps(), { identifier, locale: "en" })).toEqual({ ok: true });
  return queuedReset[0].token;
}

const NEW = { password: "Newpass456", passwordConfirm: "Newpass456", locale: "ar" };

beforeEach(async () => {
  clock = new Date("2026-12-10T10:00:00Z");
  origin = "203.0.113.1";
  queuedReset.length = 0;
  queuedChanged.length = 0;
  passwordsSet.length = 0;
  setPasswordWorks = true;
  await t.pg.exec("DELETE FROM auth.users");
  await t.db.delete(rateLimits);
});

async function limiterRows() {
  const rows = await t.db.select().from(rateLimits);
  return rows.map((r) => `${r.bucket}:${r.failures}`).sort();
}

describe("asking for a reset link", () => {
  it("gives the same answer and the same limiter calls for a known and an unknown identifier", async () => {
    await signUp();
    await t.db.delete(rateLimits); // sign-up counted its own events
    expect(await requestPasswordResetCore(deps(), { identifier: "mona@example.test", locale: "ar" })).toEqual({ ok: true });
    const known = await limiterRows();
    await t.db.delete(rateLimits);
    expect(await requestPasswordResetCore(deps(), { identifier: "ghost@example.test", locale: "ar" })).toEqual({ ok: true });
    expect(await limiterRows()).toEqual(known);
    expect(known).toEqual(["reset_identifier:1", "reset_origin:1"]);
    expect(queuedReset).toHaveLength(1);
  });

  it("sends a mobile identifier to the account email, never to a mobile number", async () => {
    await signUp();
    for (const typed of ["01012345678", "+201012345678", "٠١٠١٢٣٤٥٦٧٨"]) {
      queuedReset.length = 0;
      await t.db.delete(rateLimits);
      expect(await requestPasswordResetCore(deps(), { identifier: typed, locale: "ar" })).toEqual({ ok: true });
      expect(queuedReset.map((q) => q.to)).toEqual(["mona@example.test"]);
    }
  });

  it("replaces the older token with the newer one", async () => {
    await signUp();
    const first = await requestLink();
    const second = await requestLink();
    expect(await t.db.select().from(accountTokens).then((r) => r.filter((x) => x.purpose === "reset_password"))).toHaveLength(1);
    expect(await checkResetToken(t.db, first, clock)).toBe(false);
    expect(await checkResetToken(t.db, second, clock)).toBe(true);
  });

  it("keeps the language of the request for the email", async () => {
    await signUp();
    await requestLink();
    expect(queuedReset[0].locale).toBe("en");
  });

  it("does not count or look up input that fails validation", async () => {
    expect(await requestPasswordResetCore(deps(), { identifier: "not an identifier", locale: "ar" })).toMatchObject({ ok: false, code: "invalid" });
    expect(await requestPasswordResetCore(deps(), { identifier: "", locale: "ar" })).toMatchObject({ ok: false, code: "invalid" });
    expect(await limiterRows()).toEqual([]);
  });

  it("allows one per minute (cooldown) and five per hour (pause), the same for unknown identifiers", async () => {
    await signUp();
    for (const id of ["mona@example.test", "ghost@example.test"]) {
      await t.db.delete(rateLimits);
      clock = new Date("2026-12-10T10:00:00Z");
      const d = deps();
      expect(await requestPasswordResetCore(d, { identifier: id, locale: "ar" })).toEqual({ ok: true });
      expect(await requestPasswordResetCore(d, { identifier: id, locale: "ar" })).toEqual({ ok: false, code: "auth.cooldown" });
      for (let i = 0; i < 4; i++) {
        clock = new Date(clock.getTime() + 61_000);
        expect(await requestPasswordResetCore(d, { identifier: id, locale: "ar" })).toEqual({ ok: true });
      }
      clock = new Date(clock.getTime() + 61_000);
      const blocked = await requestPasswordResetCore(d, { identifier: id, locale: "ar" });
      expect(blocked).toMatchObject({ ok: false, code: "auth.paused" });
    }
  });

  it("applies the limits before any lookup: a blocked identifier sends nothing and issues no token", async () => {
    await signUp();
    const key = identifierKey(SECRET, "mona@example.test");
    for (let i = 0; i < 5; i++) await recordEvent(t.db, "reset_identifier", key, new Date(clock.getTime() + i * 61_000));
    clock = new Date(clock.getTime() + 5 * 61_000);
    const result = await requestPasswordResetCore(deps(), { identifier: "mona@example.test", locale: "ar" });
    expect(result).toMatchObject({ ok: false, code: "auth.paused" });
    expect(queuedReset).toHaveLength(0);
    expect(await t.db.select().from(accountTokens)).toHaveLength(1); // only the sign-up confirmation token
  });

  it("stops one origin after 20 requests in an hour, whatever the identifier", async () => {
    let blocked = 0;
    for (let i = 0; i < 22; i++) {
      clock = new Date(clock.getTime() + 2_000);
      const r = await requestPasswordResetCore(deps(), { identifier: `ghost${i}@example.test`, locale: "ar" });
      if (!r.ok && r.code === "auth.paused") blocked++;
    }
    expect(blocked).toBe(2);
    origin = "203.0.113.77";
    expect(await requestPasswordResetCore(deps(), { identifier: "ghost99@example.test", locale: "ar" })).toEqual({ ok: true });
  });

  it("never puts a token, a password or the typed text in its result", async () => {
    await signUp();
    const result = JSON.stringify(await requestPasswordResetCore(deps(), { identifier: "mona@example.test", locale: "ar" }));
    expect(result).toBe('{"ok":true}');
    expect(JSON.stringify(await requestPasswordResetCore(deps(), { identifier: "mona@example.test", locale: "ar" }))).not.toContain("mona");
  });
});

describe("completing a reset", () => {
  it("sets the password in Western-digit form whatever digit script was typed, and compares after normalising", async () => {
    await signUp();
    const token = await requestLink();
    const d = deps();
    const result = await completePasswordResetCore(d, { token, password: "Newpass٤٥٦", passwordConfirm: "Newpass456", locale: "ar" });
    expect(result).toEqual({ ok: true });
    expect(passwordsSet.map((p) => p.password)).toEqual(["Newpass456"]);
    expect(d.auth.setPasswordAndConfirm).toHaveBeenCalledTimes(1);
  });

  it("confirms the email (FR-026), revokes every session of the account, ends its auth sessions, clears the counters and queues the notice", async () => {
    const profile = await signUp();
    const other = await t.createAuthUser("other@example.test");
    await t.pg.query("INSERT INTO profiles (id, full_name, email, mobile, role, preferred_language, terms_accepted_at) VALUES ($1, 'Other Person', 'other@example.test', '+201099999999', 'client', 'ar', now())", [other]);
    await createSession(t.db, { id: "11111111-1111-4111-8111-111111111111", accountId: profile.id, keepSignedIn: false }, clock);
    await createSession(t.db, { id: "22222222-2222-4222-8222-222222222222", accountId: profile.id, keepSignedIn: true }, clock);
    await createSession(t.db, { id: "33333333-3333-4333-8333-333333333333", accountId: other, keepSignedIn: false }, clock);
    await recordEvent(t.db, "signin_identifier", identifierKey(SECRET, "mona@example.test"), clock);
    await recordEvent(t.db, "signin_identifier", identifierKey(SECRET, "+201012345678"), clock);

    const token = await requestLink();
    const d = deps();
    expect(await completePasswordResetCore(d, { token, ...NEW })).toEqual({ ok: true });

    const confirmed = await t.pg.query<{ email_confirmed_at: string | null }>("SELECT email_confirmed_at FROM auth.users WHERE id = $1", [profile.id]);
    expect(confirmed.rows[0].email_confirmed_at).not.toBeNull();
    const sessions = await t.db.select().from(appSessions);
    expect(sessions.filter((s) => s.accountId === profile.id).every((s) => s.revokedAt !== null)).toBe(true);
    expect(sessions.find((s) => s.accountId === other)?.revokedAt).toBeNull();
    expect(d.auth.endAllSessions).toHaveBeenCalledWith(profile.id);
    const rows = await limiterRows();
    expect(rows.some((r) => r.startsWith("signin_identifier"))).toBe(false);
    expect(rows.some((r) => r.startsWith("reset_identifier"))).toBe(false);
    expect(queuedChanged).toEqual([{ to: "mona@example.test", locale: "ar" }]);
  });

  it("uses the link once: a second use changes nothing", async () => {
    await signUp();
    const token = await requestLink();
    expect(await completePasswordResetCore(deps(), { token, ...NEW })).toEqual({ ok: true });
    const d = deps();
    expect(await completePasswordResetCore(d, { token, ...NEW })).toEqual({ ok: false, code: "auth.linkInvalid" });
    expect(d.auth.setPasswordAndConfirm).not.toHaveBeenCalled();
    expect(queuedChanged).toHaveLength(1);
  });

  it("refuses an expired link (1 hour), a replaced link and an unknown link without changing anything", async () => {
    await signUp();
    const first = await requestLink();
    const second = await requestLink();
    const d = deps();
    expect(await completePasswordResetCore(d, { token: first, ...NEW })).toEqual({ ok: false, code: "auth.linkInvalid" });
    expect(await completePasswordResetCore(d, { token: "not-a-real-token", ...NEW })).toEqual({ ok: false, code: "auth.linkInvalid" });
    expect(await completePasswordResetCore(d, { token: undefined, ...NEW })).toEqual({ ok: false, code: "auth.linkInvalid" });
    clock = new Date(clock.getTime() + 60 * 60_000);
    expect(await checkResetToken(t.db, second, clock)).toBe(false);
    expect(await completePasswordResetCore(d, { token: second, ...NEW })).toEqual({ ok: false, code: "auth.linkInvalid" });
    expect(d.auth.setPasswordAndConfirm).not.toHaveBeenCalled();
    expect(d.auth.endAllSessions).not.toHaveBeenCalled();
    expect(queuedChanged).toHaveLength(0);
  });

  it("checking the link does not use it up", async () => {
    await signUp();
    const token = await requestLink();
    expect(await checkResetToken(t.db, token, clock)).toBe(true);
    expect(await checkResetToken(t.db, token, clock)).toBe(true);
    expect(await completePasswordResetCore(deps(), { token, ...NEW })).toEqual({ ok: true });
  });

  it("rejects a weak password or a mismatch with field codes and keeps the link usable", async () => {
    await signUp();
    const token = await requestLink();
    const d = deps();
    expect(await completePasswordResetCore(d, { token, password: "short1", passwordConfirm: "short1", locale: "ar" })).toEqual({
      ok: false,
      code: "invalid",
      fieldErrors: { password: "password.tooShort" },
    });
    expect(await completePasswordResetCore(d, { token, password: "Newpass456", passwordConfirm: "Newpass457", locale: "ar" })).toEqual({
      ok: false,
      code: "invalid",
      fieldErrors: { passwordConfirm: "password.mismatch" },
    });
    expect(await completePasswordResetCore(d, { token, password: "Newpass456", passwordConfirm: "", locale: "ar" })).toMatchObject({ ok: false, code: "invalid" });
    expect(d.auth.setPasswordAndConfirm).not.toHaveBeenCalled();
    expect(await completePasswordResetCore(d, { token, ...NEW })).toEqual({ ok: true });
  });

  it("reports a generic error, with no notice and no session change, when the auth service refuses", async () => {
    await signUp();
    const token = await requestLink();
    setPasswordWorks = false;
    const d = deps();
    expect(await completePasswordResetCore(d, { token, ...NEW })).toEqual({ ok: false, code: "auth.genericError" });
    expect(d.auth.endAllSessions).not.toHaveBeenCalled();
    expect(queuedChanged).toHaveLength(0);
  });

  it("never puts the password or the token in a result", async () => {
    await signUp();
    const token = await requestLink();
    const results = [
      await completePasswordResetCore(deps(), { token, password: "Newpass456", passwordConfirm: "Other789x", locale: "ar" }),
      await completePasswordResetCore(deps(), { token: "bad", ...NEW }),
    ];
    const json = JSON.stringify(results);
    expect(json).not.toContain("Newpass456");
    expect(json).not.toContain(token);
  });
});
