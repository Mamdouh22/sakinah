import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { confirmEmailCore, resendConfirmationCore, type ConfirmDeps } from "@/lib/auth/confirm-email";
import { signUpCore } from "@/lib/auth/sign-up";
import { confirmEmailLink, localePath, resetPasswordLink } from "@/lib/email/links";
import { accountTokens, rateLimits } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "../db/harness";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

let clock = new Date("2026-12-10T10:00:00Z");
const confirmedIds = new Set<string>();
const queued: { to: string; token: string; locale: string }[] = [];

function deps(): ConfirmDeps {
  return {
    db: t.db,
    hmacSecret: "test-secret-not-real",
    now: () => clock,
    auth: {
      isConfirmed: async (id) => confirmedIds.has(id),
      confirmEmail: vi.fn(async (id: string) => {
        confirmedIds.add(id);
        return true;
      }),
    },
    queueConfirmation: (m) => queued.push(m),
    // Slice 003 added this step; a client has no application, so it has nothing to do here.
    afterConfirmed: async () => {},
  };
}

async function signUp() {
  const tokens: string[] = [];
  const result = await signUpCore(
    {
      db: t.db,
      hmacSecret: "test-secret-not-real",
      now: () => clock,
      originAddress: "203.0.113.1",
      auth: { createUser: async (email) => ({ ok: true, id: await t.createAuthUser(email) }), deleteUser: async () => {} },
      queueConfirmation: (m) => tokens.push(m.token),
    },
    { fullName: "Mona Ali", email: "mona@example.test", mobile: "01012345678", password: "Secret123", passwordConfirm: "Secret123", acceptTerms: "on", locale: "ar" },
  );
  expect(result.ok).toBe(true);
  return tokens[0];
}

beforeEach(async () => {
  clock = new Date("2026-12-10T10:00:00Z");
  confirmedIds.clear();
  queued.length = 0;
  await t.pg.exec("DELETE FROM auth.users");
  await t.db.delete(rateLimits);
});

describe("confirming with the link", () => {
  it("confirms once, marks the email confirmed at the auth service, and a second use is refused", async () => {
    const token = await signUp();
    const d = deps();
    expect(await confirmEmailCore(d, token)).toEqual({ ok: true });
    expect(d.auth.confirmEmail).toHaveBeenCalledTimes(1);
    expect(await confirmEmailCore(d, token)).toEqual({ ok: false, code: "auth.linkInvalid" });
    expect(d.auth.confirmEmail).toHaveBeenCalledTimes(1);
  });

  it("refuses an expired link (24 hours) without calling the auth service", async () => {
    const token = await signUp();
    clock = new Date(clock.getTime() + 24 * 3600_000);
    const d = deps();
    expect(await confirmEmailCore(d, token)).toEqual({ ok: false, code: "auth.linkInvalid" });
    expect(d.auth.confirmEmail).not.toHaveBeenCalled();
  });

  it("refuses a replaced link and accepts the newer one", async () => {
    const first = await signUp();
    clock = new Date(clock.getTime() + 61_000);
    await resendConfirmationCore(deps(), { identifier: "mona@example.test", locale: "ar" });
    const second = queued[0].token;
    expect(await confirmEmailCore(deps(), first)).toEqual({ ok: false, code: "auth.linkInvalid" });
    expect(await confirmEmailCore(deps(), second)).toEqual({ ok: true });
  });

  it("refuses an unknown token", async () => {
    expect(await confirmEmailCore(deps(), "not-a-real-token")).toEqual({ ok: false, code: "auth.linkInvalid" });
  });
});

describe("resending the confirmation email", () => {
  it("gives the same neutral answer for a known and an unknown address, and sends only for the known one", async () => {
    await signUp();
    clock = new Date(clock.getTime() + 61_000);
    expect(await resendConfirmationCore(deps(), { identifier: "mona@example.test", locale: "en" })).toEqual({ ok: true });
    expect(await resendConfirmationCore(deps(), { identifier: "nobody@example.test", locale: "en" })).toEqual({ ok: true });
    expect(queued).toHaveLength(1);
    expect(queued[0]).toMatchObject({ to: "mona@example.test", locale: "en" });
  });

  it("finds the account by mobile number and sends to the account email", async () => {
    await signUp();
    clock = new Date(clock.getTime() + 61_000);
    await resendConfirmationCore(deps(), { identifier: "+201012345678", locale: "ar" });
    expect(queued.map((q) => q.to)).toEqual(["mona@example.test"]);
  });

  it("sends nothing for an account that is already confirmed, with the same answer", async () => {
    await signUp();
    const [{ accountId }] = await t.db.select({ accountId: accountTokens.accountId }).from(accountTokens);
    confirmedIds.add(accountId);
    clock = new Date(clock.getTime() + 61_000);
    expect(await resendConfirmationCore(deps(), { identifier: "mona@example.test", locale: "ar" })).toEqual({ ok: true });
    expect(queued).toHaveLength(0);
  });

  it("replaces the older token", async () => {
    await signUp();
    clock = new Date(clock.getTime() + 61_000);
    await resendConfirmationCore(deps(), { identifier: "mona@example.test", locale: "ar" });
    expect(await t.db.select().from(accountTokens)).toHaveLength(1);
  });

  it("allows one per minute (cooldown) and five per hour (pause), the same for unknown addresses", async () => {
    await signUp(); // sign-up already counted the first email and started the gap
    const d = deps();
    expect(await resendConfirmationCore(d, { identifier: "mona@example.test", locale: "ar" })).toEqual({ ok: false, code: "auth.cooldown" });
    for (const id of ["mona@example.test", "ghost@example.test"]) {
      let sent = 0;
      for (let i = 0; i < 5; i++) {
        clock = new Date(clock.getTime() + 61_000);
        const r = await resendConfirmationCore(d, { identifier: id, locale: "ar" });
        if (r.ok) sent++;
      }
      // Ghost: 5 allowed; Mona: 4 allowed, because sign-up used one of her five.
      expect(sent).toBe(id.startsWith("mona") ? 4 : 5);
      clock = new Date(clock.getTime() + 61_000);
      const blocked = await resendConfirmationCore(d, { identifier: id, locale: "ar" });
      expect(blocked).toMatchObject({ ok: false, code: "auth.paused" });
    }
  });

  it("does not count or answer for input that fails validation", async () => {
    const r = await resendConfirmationCore(deps(), { identifier: "not valid", locale: "ar" });
    expect(r).toEqual({ ok: false, code: "invalid", fieldErrors: { identifier: "loginIdentifier.invalid" } });
    expect(await t.db.select().from(rateLimits)).toHaveLength(0);
  });
});

describe("links in emails", () => {
  it("Arabic has no prefix and English uses /en", () => {
    expect(localePath("ar", "/confirm-email")).toBe("/confirm-email");
    expect(localePath("en", "/confirm-email")).toBe("/en/confirm-email");
    expect(confirmEmailLink("http://localhost:3000/", "ar", "abc_-")).toBe("http://localhost:3000/confirm-email?token=abc_-");
    expect(confirmEmailLink("http://localhost:3000", "en", "abc")).toBe("http://localhost:3000/en/confirm-email?token=abc");
    expect(resetPasswordLink("https://example.test", "en", "t")).toBe("https://example.test/en/reset-password?token=t");
  });
});
