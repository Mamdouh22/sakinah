import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { confirmEmailCore, type ConfirmDeps } from "@/lib/auth/confirm-email";
import { issueToken } from "@/lib/auth/tokens";
import { applicationVersions, professionalApplications, profiles } from "@/lib/db/schema";
import { makeReviewable } from "@/lib/onboarding/applications-repo";
import { createTestDb, type TestDb } from "../db/harness";

// research R-08: confirming the email makes an application reviewable, once, and changes nothing for a client.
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

const T0 = new Date("2026-12-13T10:00:00Z");
const LATER = new Date("2026-12-13T12:00:00Z");
let counter = 0;

async function account(role: "client" | "applicant") {
  const id = await t.createAuthUser();
  const n = ++counter;
  await t.db.insert(profiles).values({ id, fullName: "Mona Ahmed", email: `c${n}@example.test`, mobile: `+2010${String(n).padStart(8, "0")}`, role, preferredLanguage: "ar", termsAcceptedAt: T0 });
  return id;
}
async function application(accountId: string, status: "awaiting_email" | "needs_info" | "rejected" = "awaiting_email") {
  const [row] = await t.db.insert(professionalApplications).values({ accountId, professionalType: "therapist", status }).returning();
  await t.db.insert(applicationVersions).values({ applicationId: row.id, versionNo: 1, fullName: "Mona Ahmed", yearsOfExperience: 3, specialtyCodes: ["individual_therapy"], termsAcceptedAt: T0, submittedAt: T0 });
  return row.id;
}
const read = async (id: string) => (await t.db.select().from(professionalApplications).where(eq(professionalApplications.id, id)))[0];

function deps(now: Date, afterConfirmed: ConfirmDeps["afterConfirmed"]): ConfirmDeps {
  return {
    db: t.db,
    hmacSecret: "test-secret-not-real",
    now: () => now,
    auth: { isConfirmed: async () => false, confirmEmail: async () => true },
    queueConfirmation: () => {},
    afterConfirmed,
  };
}

describe("makeReviewable", () => {
  it("moves awaiting_email to under_review and sets reviewable_at", async () => {
    const id = await application(await account("applicant"));
    expect(await makeReviewable(t.db, (await read(id)).accountId, T0)).toBe(true);
    const row = await read(id);
    expect(row.status).toBe("under_review");
    expect(row.reviewableAt?.getTime()).toBe(T0.getTime());
  });

  it("is idempotent: a second call changes nothing and keeps the first time", async () => {
    const id = await application(await account("applicant"));
    const accountId = (await read(id)).accountId;
    await makeReviewable(t.db, accountId, T0);
    expect(await makeReviewable(t.db, accountId, LATER)).toBe(false);
    const row = await read(id);
    expect(row.status).toBe("under_review");
    expect(row.reviewableAt?.getTime()).toBe(T0.getTime());
  });

  it("does nothing for an account with no application, and for an application in another status", async () => {
    expect(await makeReviewable(t.db, await account("client"), T0)).toBe(false);
    const accountId = await account("applicant");
    const id = await application(accountId, "needs_info");
    expect(await makeReviewable(t.db, accountId, T0)).toBe(false);
    expect((await read(id)).status).toBe("needs_info");
  });
});

describe("the confirm hook", () => {
  const hook = (now: Date) => async (accountId: string) => {
    await makeReviewable(t.db, accountId, now);
  };

  it("confirming the email makes the applicant's application reviewable", async () => {
    const accountId = await account("applicant");
    const id = await application(accountId);
    const token = await issueToken(t.db, accountId, "confirm_email", T0);
    expect(await confirmEmailCore(deps(LATER, hook(LATER)), token)).toEqual({ ok: true });
    const row = await read(id);
    expect(row.status).toBe("under_review");
    expect(row.reviewableAt?.getTime()).toBe(LATER.getTime());
  });

  it("confirming a client's email works as before and touches no application", async () => {
    const accountId = await account("client");
    const token = await issueToken(t.db, accountId, "confirm_email", T0);
    const afterConfirmed = vi.fn(hook(LATER));
    expect(await confirmEmailCore(deps(LATER, afterConfirmed), token)).toEqual({ ok: true });
    expect(await t.db.select().from(professionalApplications)).toHaveLength(0);
    expect((await t.db.select().from(profiles).where(eq(profiles.id, accountId)))[0].role).toBe("client");
  });

  it("a second use of the link does nothing more", async () => {
    const accountId = await account("applicant");
    await application(accountId);
    const token = await issueToken(t.db, accountId, "confirm_email", T0);
    const afterConfirmed = vi.fn(hook(LATER));
    await confirmEmailCore(deps(LATER, afterConfirmed), token);
    expect(await confirmEmailCore(deps(LATER, afterConfirmed), token)).toEqual({ ok: false, code: "auth.linkInvalid" });
    expect(afterConfirmed).toHaveBeenCalledTimes(1);
  });

  it("does not run when the auth service fails to confirm", async () => {
    const accountId = await account("applicant");
    await application(accountId);
    const token = await issueToken(t.db, accountId, "confirm_email", T0);
    const afterConfirmed = vi.fn();
    const d = deps(LATER, afterConfirmed);
    expect(await confirmEmailCore({ ...d, auth: { ...d.auth, confirmEmail: async () => false } }, token)).toEqual({ ok: false, code: "auth.genericError" });
    expect(afterConfirmed).not.toHaveBeenCalled();
  });

  it("a failure inside the hook does not undo the confirmation (the status page heals it later)", async () => {
    const accountId = await account("applicant");
    await application(accountId);
    const token = await issueToken(t.db, accountId, "confirm_email", T0);
    const result = await confirmEmailCore(
      deps(LATER, async () => {
        throw new Error("database blip");
      }),
      token,
    );
    expect(result).toEqual({ ok: true });
  });
});
