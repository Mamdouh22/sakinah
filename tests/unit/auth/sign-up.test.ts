import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { accountTokens, profiles, rateLimits } from "@/lib/db/schema";
import { signUpCore, type AuthAdmin, type SignUpDeps, type SignUpResult } from "@/lib/auth/sign-up";
import { createTestDb, type TestDb } from "../db/harness";

/**
 * Sign-up core (tasks.md T039): fake auth service, fake mailer, in-process database. Nothing here contacts Supabase.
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

type Fakes = { deps: SignUpDeps; createUser: ReturnType<typeof vi.fn>; deleteUser: ReturnType<typeof vi.fn>; queued: { to: string; token: string; locale: string }[] };

function fakes(options: { origin?: string; createFails?: "exists" | "failed" } = {}): Fakes {
  const createUser = vi.fn(async (email: string, password: string) => {
    void password;
    if (options.createFails) return { ok: false as const, reason: options.createFails };
    return { ok: true as const, id: await t.createAuthUser(email) };
  });
  const deleteUser = vi.fn(async (id: string) => {
    await t.pg.query("DELETE FROM auth.users WHERE id = $1", [id]);
  });
  const queued: Fakes["queued"] = [];
  const auth: AuthAdmin = { createUser, deleteUser };
  const deps: SignUpDeps = {
    db: t.db,
    hmacSecret: SECRET,
    now: () => T0,
    originAddress: options.origin ?? "203.0.113.5",
    auth,
    queueConfirmation: (m) => queued.push(m),
  };
  return { deps, createUser, deleteUser, queued };
}

const valid = (over: Record<string, unknown> = {}) => ({
  fullName: "Mona Ali",
  email: "mona@example.test",
  mobile: "01012345678",
  password: "Secret123",
  passwordConfirm: "Secret123",
  acceptTerms: "on",
  locale: "en",
  ...over,
});

async function counts() {
  const [p, tk, users] = await Promise.all([
    t.db.select().from(profiles),
    t.db.select().from(accountTokens),
    t.pg.query<{ n: number }>("SELECT count(*)::int AS n FROM auth.users"),
  ]);
  return { profiles: p.length, tokens: tk.length, users: users.rows[0].n };
}

beforeEach(async () => {
  await t.pg.exec("DELETE FROM auth.users");
  await t.db.delete(rateLimits);
});

const failed = (r: SignUpResult) => {
  if (r.ok) throw new Error("expected a failure");
  return r;
};

describe("fields", () => {
  it("requires both the email and the mobile number", async () => {
    const f = fakes();
    const noMobile = failed(await signUpCore(f.deps, valid({ mobile: "" })));
    expect(noMobile).toMatchObject({ code: "invalid", fieldErrors: { mobile: "required" } });
    const noEmail = failed(await signUpCore(f.deps, valid({ email: "  " })));
    expect(noEmail).toMatchObject({ code: "invalid", fieldErrors: { email: "required" } });
    expect(f.createUser).not.toHaveBeenCalled();
    expect(await counts()).toEqual({ profiles: 0, tokens: 0, users: 0 });
  });

  it("gives each problem its own code on its own field and creates nothing", async () => {
    const f = fakes();
    const result = failed(
      await signUpCore(f.deps, valid({ fullName: "Mona", password: "short", passwordConfirm: "other", acceptTerms: "", email: "nope", mobile: "123" })),
    );
    expect(result).toMatchObject({
      code: "invalid",
      fieldErrors: {
        fullName: "name.twoWords",
        email: "email.invalid",
        mobile: "mobile.invalid",
        password: "password.tooShort",
        passwordConfirm: "password.mismatch",
        acceptTerms: "terms.required",
      },
    });
    expect(f.queued).toHaveLength(0);
    expect(await counts()).toEqual({ profiles: 0, tokens: 0, users: 0 });
  });

  it("does not count input that fails validation against the limits", async () => {
    const f = fakes();
    await signUpCore(f.deps, valid({ email: "bad" }));
    expect(await t.db.select().from(rateLimits)).toHaveLength(0);
  });
});

describe("a successful sign-up", () => {
  it.each([["01012345678"], ["+201012345678"], ["0101-234-5678"], ["٠١٠١٢٣٤٥٦٧٨"], ["۰۱۰۱۲۳۴۵۶۷۸"], ["0101 234 5678"]])(
    "stores the mobile normalised from %s",
    async (typed) => {
      const f = fakes();
      const result = await signUpCore(f.deps, valid({ mobile: typed }));
      expect(result).toEqual({ ok: true, email: "mona@example.test" });
      const [row] = await t.db.select().from(profiles);
      expect(row.mobile).toBe("+201012345678");
    },
  );

  it("stores role client whatever the form says, and ignores every extra field", async () => {
    const f = fakes();
    await signUpCore(f.deps, valid({ role: "admin", isAdmin: true, accountRole: "professional" }));
    const [row] = await t.db.select().from(profiles);
    expect(row.role).toBe("client");
    expect(row.preferredLanguage).toBe("en");
    expect(row.email).toBe("mona@example.test");
    expect(row.fullName).toBe("Mona Ali");
    expect(row.termsAcceptedAt).toEqual(T0);
  });

  it("creates the auth user unconfirmed, issues a token and queues exactly one email to the sign-up address", async () => {
    const f = fakes();
    await signUpCore(f.deps, valid({ email: "Mona@Example.test", locale: "ar" }));
    expect(f.createUser).toHaveBeenCalledWith("mona@example.test", "Secret123");
    expect(f.queued).toHaveLength(1);
    expect(f.queued[0]).toMatchObject({ to: "mona@example.test", locale: "ar" });
    const [token] = await t.db.select().from(accountTokens);
    expect(token.purpose).toBe("confirm_email");
    expect(token.tokenHash).not.toBe(f.queued[0].token);
    expect(token.expiresAt).toEqual(new Date(T0.getTime() + 24 * 3600_000));
  });

  it("sends a password typed with Arabic-Indic or Eastern Arabic-Indic digits in the Western-digit form (FR-003a)", async () => {
    const western = fakes();
    await signUpCore(western.deps, valid({ email: "a@example.test", mobile: "01011111111" }));
    const arabic = fakes();
    await signUpCore(arabic.deps, valid({ email: "b@example.test", mobile: "01022222222", password: "Secret١٢٣", passwordConfirm: "Secret١٢٣" }));
    const eastern = fakes();
    await signUpCore(eastern.deps, valid({ email: "c@example.test", mobile: "01033333333", password: "Secret۱۲۳", passwordConfirm: "Secret۱۲۳" }));
    const sent = (f: Fakes) => f.createUser.mock.calls[0][1];
    expect(sent(arabic)).toBe("Secret123");
    expect(sent(eastern)).toBe("Secret123");
    expect(sent(arabic)).toBe(sent(western));
  });

  it("accepts a confirmation typed in the other digit script", async () => {
    const f = fakes();
    const result = await signUpCore(f.deps, valid({ password: "Secret123", passwordConfirm: "Secret١٢٣" }));
    expect(result.ok).toBe(true);
  });
});

describe("already registered (the four clash cases)", () => {
  async function seed() {
    await signUpCore(fakes().deps, valid({ email: "one@example.test", mobile: "01011111111" }));
    await signUpCore(fakes().deps, valid({ email: "two@example.test", mobile: "01022222222" }));
    return counts();
  }

  it("email only: auth.emailTaken on email", async () => {
    const before = await seed();
    const f = fakes();
    const r = failed(await signUpCore(f.deps, valid({ email: "ONE@example.test", mobile: "01099999999" })));
    expect(r).toEqual({ ok: false, code: "taken", fieldErrors: { email: "auth.emailTaken" } });
    expect(f.createUser).not.toHaveBeenCalled();
    expect(f.queued).toHaveLength(0);
    expect(await counts()).toEqual(before);
  });

  it("mobile only: auth.mobileTaken on mobile (any typed form)", async () => {
    const before = await seed();
    const f = fakes();
    const r = failed(await signUpCore(f.deps, valid({ email: "new@example.test", mobile: "+201011111111" })));
    expect(r).toEqual({ ok: false, code: "taken", fieldErrors: { mobile: "auth.mobileTaken" } });
    expect(f.queued).toHaveLength(0);
    expect(await counts()).toEqual(before);
  });

  it("both in one account: both codes, each on its field", async () => {
    const before = await seed();
    const f = fakes();
    const r = failed(await signUpCore(f.deps, valid({ email: "one@example.test", mobile: "01011111111" })));
    expect(r).toEqual({ ok: false, code: "taken", fieldErrors: { email: "auth.emailTaken", mobile: "auth.mobileTaken" } });
    expect(await counts()).toEqual(before);
  });

  it("both in two accounts: both codes, each on its field", async () => {
    const before = await seed();
    const f = fakes();
    const r = failed(await signUpCore(f.deps, valid({ email: "one@example.test", mobile: "01022222222" })));
    expect(r).toEqual({ ok: false, code: "taken", fieldErrors: { email: "auth.emailTaken", mobile: "auth.mobileTaken" } });
    expect(f.createUser).not.toHaveBeenCalled();
    expect(f.queued).toHaveLength(0);
    expect(await counts()).toEqual(before);
  });

  it("an email that only the auth service knows (no profile) is also already registered, and nothing is created", async () => {
    const f = fakes({ createFails: "exists" });
    const r = failed(await signUpCore(f.deps, valid()));
    expect(r).toEqual({ ok: false, code: "taken", fieldErrors: { email: "auth.emailTaken" } });
    expect(f.queued).toHaveLength(0);
    expect(await counts()).toEqual({ profiles: 0, tokens: 0, users: 0 });
  });
});

describe("limits", () => {
  it("counts every sign-up that passes validation in signup_origin and pauses at 30 in an hour", async () => {
    const f = fakes({ origin: "198.51.100.9" });
    for (let i = 0; i < 30; i++) {
      const digits = String(10_000_000 + i);
      const r = await signUpCore(f.deps, valid({ email: `p${i}@example.test`, mobile: `010${digits}` }));
      expect(r.ok).toBe(true);
    }
    const blocked = failed(await signUpCore(f.deps, valid({ email: "late@example.test", mobile: "01055555555" })));
    expect(blocked).toEqual({ ok: false, code: "auth.paused", retryInMinutes: 60 });
    expect((await counts()).users).toBe(30);
  });

  it("pauses an origin after 10 already-registered outcomes, even for a new address", async () => {
    await signUpCore(fakes().deps, valid({ email: "taken@example.test", mobile: "01011111111" }));
    const f = fakes({ origin: "198.51.100.77" });
    for (let i = 0; i < 10; i++) {
      const r = failed(await signUpCore(f.deps, valid({ email: "taken@example.test", mobile: `0102${String(1000000 + i)}` })));
      expect(r.code).toBe("taken");
    }
    const after = failed(await signUpCore(f.deps, valid({ email: "fresh@example.test", mobile: "01077777777" })));
    expect(after).toEqual({ ok: false, code: "auth.paused", retryInMinutes: 60 });
    expect(f.queued).toHaveLength(0);
    // Another origin is not affected.
    const other = fakes({ origin: "198.51.100.78" });
    expect((await signUpCore(other.deps, valid({ email: "fresh@example.test", mobile: "01077777777" }))).ok).toBe(true);
  });

  it("starts the one-per-minute resend gap for the new address", async () => {
    const f = fakes();
    await signUpCore(f.deps, valid());
    const rows = await t.db.select().from(rateLimits);
    expect(rows.some((r) => r.bucket === "confirm_target" && r.blockedUntil && r.blockedUntil.getTime() === T0.getTime() + 60_000)).toBe(true);
  });
});

describe("failures after the auth user exists", () => {
  it("a profile insert failure removes the new auth user and sends no email", async () => {
    // The unique index decides a race: the mobile appears between the clash check and the insert.
    const f = fakes();
    const original = f.createUser.getMockImplementation() as (email: string, password: string) => Promise<{ ok: true; id: string }>;
    f.createUser.mockImplementation(async (email: string, password: string) => {
      const made = await original(email, password);
      const other = await t.createAuthUser("racer@example.test");
      await t.db.insert(profiles).values({
        id: other,
        fullName: "Racer One",
        email: "racer@example.test",
        mobile: "+201012345678",
        role: "client",
        preferredLanguage: "ar",
        termsAcceptedAt: T0,
      });
      return made;
    });
    const r = failed(await signUpCore(f.deps, valid()));
    expect(r).toEqual({ ok: false, code: "taken", fieldErrors: { mobile: "auth.mobileTaken" } });
    expect(f.deleteUser).toHaveBeenCalledTimes(1);
    expect(f.queued).toHaveLength(0);
    const users = await t.pg.query<{ email: string }>("SELECT email FROM auth.users");
    expect(users.rows.map((u) => u.email)).toEqual(["racer@example.test"]);
    expect(await t.db.select().from(accountTokens)).toHaveLength(0);
  });

  it("an auth service failure creates nothing and says so without details", async () => {
    const f = fakes({ createFails: "failed" });
    const r = failed(await signUpCore(f.deps, valid()));
    expect(r).toEqual({ ok: false, code: "auth.genericError" });
    expect(JSON.stringify(r)).not.toContain("Secret123");
    expect(f.queued).toHaveLength(0);
  });
});
