import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { profiles } from "@/lib/db/schema";
import { createAdmin, type AdminAuth } from "../../../scripts/create-admin";
import { createTestDb, type TestDb } from "../db/harness";

/**
 * The core of scripts/create-admin.ts (tasks.md T081, research R-10): in-process database, fake auth service.
 * Nothing here contacts Supabase and the script's command-line part is not started by the import.
 */
let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await t.pg.exec("DELETE FROM profiles; DELETE FROM auth.users;");
});

function fakeAuth(options: { fails?: "exists" | "failed" } = {}) {
  const createConfirmedUser = vi.fn(async (email: string, password: string) => {
    void password;
    if (options.fails) return { ok: false as const, reason: options.fails };
    return { ok: true as const, id: await t.createAuthUser(email) };
  });
  const deleteUser = vi.fn(async (id: string) => {
    await t.pg.query("DELETE FROM auth.users WHERE id = $1", [id]);
  });
  const auth: AdminAuth = { createConfirmedUser, deleteUser };
  return { auth, createConfirmedUser, deleteUser };
}

const valid = (over: Partial<{ name: string; email: string; mobile: string; password: string }> = {}) => ({
  name: "Mona Ali",
  email: "Owner@Example.test",
  mobile: "01012345678",
  password: "Secret123",
  ...over,
});

const NOW = new Date("2026-12-11T10:00:00Z");

async function rows() {
  return t.db.select().from(profiles);
}

describe("create-admin core", () => {
  it("creates exactly one admin profile, with the normalised email, mobile and a confirmed user", async () => {
    const f = fakeAuth();
    const result = await createAdmin({ db: t.db, auth: f.auth, now: () => NOW }, valid());
    expect(result.ok).toBe(true);
    const all = await rows();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ role: "admin", email: "owner@example.test", mobile: "+201012345678", fullName: "Mona Ali", preferredLanguage: "ar" });
    expect(f.createConfirmedUser).toHaveBeenCalledWith("owner@example.test", "Secret123");
  });

  it("refuses when any admin already exists, and creates nothing", async () => {
    await createAdmin({ db: t.db, auth: fakeAuth().auth, now: () => NOW }, valid());
    const second = fakeAuth();
    const result = await createAdmin({ db: t.db, auth: second.auth }, valid({ email: "other@example.test", mobile: "01112345678" }));
    expect(result).toEqual({ ok: false, code: "adminExists" });
    expect(second.createConfirmedUser).not.toHaveBeenCalled();
    expect(await rows()).toHaveLength(1);
  });

  it("refuses when the existing admin is the only admin even if the new details differ in every way", async () => {
    const id = await t.createAuthUser("pre@example.test");
    await t.pg.query(
      "INSERT INTO profiles (id, full_name, email, mobile, role, preferred_language, terms_accepted_at) VALUES ($1, 'Pre Admin', 'pre@example.test', '+201212345678', 'admin', 'ar', now())",
      [id],
    );
    const f = fakeAuth();
    expect(await createAdmin({ db: t.db, auth: f.auth }, valid())).toEqual({ ok: false, code: "adminExists" });
    expect(f.createConfirmedUser).not.toHaveBeenCalled();
  });

  it("is not stopped by existing clients or professionals", async () => {
    const id = await t.createAuthUser("client@example.test");
    await t.pg.query(
      "INSERT INTO profiles (id, full_name, email, mobile, role, preferred_language, terms_accepted_at) VALUES ($1, 'Some Client', 'client@example.test', '+201212345678', 'client', 'ar', now())",
      [id],
    );
    const result = await createAdmin({ db: t.db, auth: fakeAuth().auth }, valid());
    expect(result.ok).toBe(true);
  });

  it("rejects a password that fails the shared rule, without creating anything", async () => {
    for (const password of ["short1", "onlyletters", "12345678"]) {
      const f = fakeAuth();
      const result = await createAdmin({ db: t.db, auth: f.auth }, valid({ password }));
      expect(result).toEqual({ ok: false, code: "invalid", fields: ["password"] });
      expect(f.createConfirmedUser).not.toHaveBeenCalled();
    }
    expect(await rows()).toHaveLength(0);
  });

  it("rejects a mobile number that fails normaliseMobile", async () => {
    for (const mobile of ["0123", "01312345678", "+441234567890", "not a number"]) {
      const f = fakeAuth();
      const result = await createAdmin({ db: t.db, auth: f.auth }, valid({ mobile }));
      expect(result).toEqual({ ok: false, code: "invalid", fields: ["mobile"] });
      expect(f.createConfirmedUser).not.toHaveBeenCalled();
    }
  });

  it("rejects a bad name or email and lists every bad field", async () => {
    const result = await createAdmin({ db: t.db, auth: fakeAuth().auth }, valid({ name: "Mona", email: "nope" }));
    expect(result).toEqual({ ok: false, code: "invalid", fields: ["name", "email"] });
  });

  it("normalises the password like every other password: Arabic-Indic digits become 0-9 before it is sent", async () => {
    const f = fakeAuth();
    const result = await createAdmin({ db: t.db, auth: f.auth }, valid({ password: "Secret١٢٣" }));
    expect(result.ok).toBe(true);
    expect(f.createConfirmedUser).toHaveBeenCalledWith("owner@example.test", "Secret123");
  });

  it("removes the new user again when the profile cannot be written", async () => {
    // Same mobile as an existing client is caught first; force the insert to fail by taking the mobile after the check.
    const f = fakeAuth();
    const auth: AdminAuth = {
      createConfirmedUser: async (email, password) => {
        const created = await f.auth.createConfirmedUser(email, password);
        const other = await t.createAuthUser("racer@example.test");
        await t.pg.query(
          "INSERT INTO profiles (id, full_name, email, mobile, role, preferred_language, terms_accepted_at) VALUES ($1, 'Race Winner', 'racer@example.test', '+201012345678', 'client', 'ar', now())",
          [other],
        );
        return created;
      },
      deleteUser: f.deleteUser,
    };
    const result = await createAdmin({ db: t.db, auth }, valid());
    expect(result).toEqual({ ok: false, code: "mobileTaken" });
    expect(f.deleteUser).toHaveBeenCalledTimes(1);
    expect((await rows()).filter((p) => p.role === "admin")).toHaveLength(0);
  });

  it("reports an email already known to the auth service, and a failure, without creating a profile", async () => {
    expect(await createAdmin({ db: t.db, auth: fakeAuth({ fails: "exists" }).auth }, valid())).toEqual({ ok: false, code: "emailTaken" });
    expect(await createAdmin({ db: t.db, auth: fakeAuth({ fails: "failed" }).auth }, valid())).toEqual({ ok: false, code: "failed" });
    expect(await rows()).toHaveLength(0);
  });
});
