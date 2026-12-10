import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { findProfileByEmail, findProfileByMobile, insertClientProfile, insertClientProfileOrRemoveUser, type NewClientProfile } from "@/lib/auth/accounts";
import { profiles } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "./harness";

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

const T0 = new Date("2026-12-10T10:00:00Z");
async function profile(email: string, mobile: string): Promise<NewClientProfile> {
  return { id: await t.createAuthUser(email), fullName: "Test Person", email, mobile, preferredLanguage: "ar", termsAcceptedAt: T0 };
}

describe("account repository", () => {
  it("finds a profile by email in any letter case and by normalised mobile", async () => {
    await insertClientProfile(t.db, await profile("Mona@Example.test", "+201012345678"));
    expect((await findProfileByEmail(t.db, "MONA@example.TEST"))?.mobile).toBe("+201012345678");
    expect((await findProfileByMobile(t.db, "+201012345678"))?.email).toBe("mona@example.test");
    expect(await findProfileByEmail(t.db, "nobody@example.test")).toBeNull();
    expect(await findProfileByMobile(t.db, "+201099999999")).toBeNull();
  });

  it("always stores role client", async () => {
    await insertClientProfile(t.db, await profile("a@example.test", "+201011111111"));
    expect((await t.db.select().from(profiles))[0].role).toBe("client");
  });

  it("two simultaneous sign-ups with one mobile number leave exactly one profile", async () => {
    const a = await profile("a@example.test", "+201012345678");
    const b = await profile("b@example.test", "+201012345678");
    const results = await Promise.all([insertClientProfile(t.db, a), insertClientProfile(t.db, b)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toEqual({ ok: false, clash: "mobile" });
    expect(await t.db.select().from(profiles)).toHaveLength(1);
  });

  it("two simultaneous sign-ups with one email (any case) leave exactly one profile", async () => {
    const a = await profile("a@example.test", "+201011111111");
    const b = await profile("A@Example.test", "+201022222222");
    const results = await Promise.all([insertClientProfile(t.db, a), insertClientProfile(t.db, b)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toEqual({ ok: false, clash: "email" });
  });

  it("removes the new auth user when the profile insert is refused", async () => {
    await insertClientProfile(t.db, await profile("a@example.test", "+201011111111"));
    const loser = await profile("b@example.test", "+201011111111");
    const removed: string[] = [];
    const result = await insertClientProfileOrRemoveUser(t.db, loser, async (id) => {
      removed.push(id);
    });
    expect(result).toEqual({ ok: false, clash: "mobile" });
    expect(removed).toEqual([loser.id]);
  });

  it("removes the new auth user and rethrows when the insert fails for another reason", async () => {
    const bad = await profile("c@example.test", "0101"); // fails the mobile pattern check, not a unique violation
    const removed: string[] = [];
    await expect(insertClientProfileOrRemoveUser(t.db, bad, async (id) => void removed.push(id))).rejects.toBeDefined();
    expect(removed).toEqual([bad.id]);
  });
});
