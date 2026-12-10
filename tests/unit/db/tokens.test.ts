import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { insertClientProfile } from "@/lib/auth/accounts";
import { consumeToken, hashToken, isTokenUsable, issueToken } from "@/lib/auth/tokens";
import { accountTokens } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "./harness";

let t: TestDb;
let accountId: string;
let otherId: string;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await t.pg.exec("DELETE FROM auth.users");
  accountId = await t.createAuthUser("a@example.test");
  otherId = await t.createAuthUser("b@example.test");
  const base = { fullName: "Test Person", preferredLanguage: "ar" as const, termsAcceptedAt: new Date() };
  await insertClientProfile(t.db, { ...base, id: accountId, email: "a@example.test", mobile: "+201011111111" });
  await insertClientProfile(t.db, { ...base, id: otherId, email: "b@example.test", mobile: "+201022222222" });
});

const T0 = new Date("2026-12-10T10:00:00Z");
const HOUR = 3600_000;

describe("account tokens (storage)", () => {
  it("stores only the hash, never the token", async () => {
    const token = await issueToken(t.db, accountId, "confirm_email", T0);
    const [row] = await t.db.select().from(accountTokens);
    expect(row.tokenHash).toBe(hashToken(token));
    expect(JSON.stringify(row)).not.toContain(token);
  });

  it("a new confirm token deletes the older unused one, and the old link stops working", async () => {
    const first = await issueToken(t.db, accountId, "confirm_email", T0);
    const second = await issueToken(t.db, accountId, "confirm_email", new Date(T0.getTime() + 1000));
    expect(await t.db.select().from(accountTokens)).toHaveLength(1);
    expect(await consumeToken(t.db, first, "confirm_email", T0)).toBeNull();
    expect(await consumeToken(t.db, second, "confirm_email", T0)).toEqual({ accountId });
  });

  it("replacing does not touch another account or another purpose", async () => {
    await issueToken(t.db, otherId, "confirm_email", T0);
    await issueToken(t.db, accountId, "reset_password", T0);
    await issueToken(t.db, accountId, "confirm_email", T0);
    expect(await t.db.select().from(accountTokens)).toHaveLength(3);
  });

  it("consuming a token twice succeeds once, also when both clicks arrive together", async () => {
    const token = await issueToken(t.db, accountId, "confirm_email", T0);
    const results = await Promise.all([1, 2, 3].map(() => consumeToken(t.db, token, "confirm_email", T0)));
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await consumeToken(t.db, token, "confirm_email", T0)).toBeNull();
    const [row] = await t.db.select().from(accountTokens);
    expect(row.usedAt).toEqual(T0);
  });

  it("an expired token never consumes, and the boundary is exact", async () => {
    const token = await issueToken(t.db, accountId, "confirm_email", T0);
    const expiry = new Date(T0.getTime() + 24 * HOUR);
    expect(await consumeToken(t.db, token, "confirm_email", expiry)).toBeNull();
    expect(await consumeToken(t.db, token, "confirm_email", new Date(expiry.getTime() + 1))).toBeNull();
    expect(await consumeToken(t.db, token, "confirm_email", new Date(expiry.getTime() - 1))).toEqual({ accountId });
  });

  it("a token of one purpose never works for the other", async () => {
    const token = await issueToken(t.db, accountId, "reset_password", T0);
    expect(await consumeToken(t.db, token, "confirm_email", T0)).toBeNull();
  });

  it("checking a token does not use it up", async () => {
    const token = await issueToken(t.db, accountId, "confirm_email", T0);
    expect(await isTokenUsable(t.db, token, "confirm_email", T0)).toBe(true);
    expect(await isTokenUsable(t.db, token, "confirm_email", T0)).toBe(true);
    expect(await consumeToken(t.db, token, "confirm_email", T0)).toEqual({ accountId });
    expect(await isTokenUsable(t.db, token, "confirm_email", T0)).toBe(false);
  });

  it("unknown, empty and oversized tokens are refused", async () => {
    for (const bad of ["nope", "", "x".repeat(500), undefined, 42, null]) {
      expect(await consumeToken(t.db, bad, "confirm_email", T0)).toBeNull();
      expect(await isTokenUsable(t.db, bad, "confirm_email", T0)).toBe(false);
    }
  });
});
