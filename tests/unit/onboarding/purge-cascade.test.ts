import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { UNCONFIRMED_PURGE_STATEMENT } from "@/lib/db/purge-unconfirmed";
import { applicationDocuments, applicationVersions, professionalApplications, profiles, reviewDecisions, storageDeletions } from "@/lib/db/schema";
import { documentPath } from "@/lib/onboarding/storage";
import { createTestDb, type TestDb } from "../db/harness";
import { resetOnboarding, seedApplicant, seedDecision, T0 } from "./seed";

/**
 * FR-027, SC-012. The existing 7-day purge (UNCONFIRMED_PURGE_STATEMENT, unchanged) removes the account, and every table
 * that hangs off it goes by cascade. The trigger on application_documents queues each stored file for removal, so nothing
 * stays in storage. The email and mobile are free again.
 */
let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetOnboarding(t);
});

const ageAccount = (accountId: string, days: number) => t.pg.query("UPDATE auth.users SET created_at = now() - make_interval(days => $2) WHERE id = $1", [accountId, days]);
const count = async (table: string) => Number((await t.pg.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n);

describe("the 7-day purge of an unconfirmed applicant", () => {
  it("removes application, versions, documents and decisions, queues every stored path, and frees the email and mobile", async () => {
    const s = await seedApplicant(t, { status: "awaiting_email", certificates: 2 });
    await seedDecision(t, s.applicationId!, "needs_info", "Please add the licence number.");
    const paths = [s.documentIds.identity, ...s.documentIds.certificates].map((id) => documentPath(s.applicationId!, id)).sort();
    await ageAccount(s.accountId, 8);

    await t.pg.query(UNCONFIRMED_PURGE_STATEMENT);

    expect(await t.db.select().from(professionalApplications)).toHaveLength(0);
    expect(await t.db.select().from(applicationVersions)).toHaveLength(0);
    expect(await t.db.select().from(applicationDocuments)).toHaveLength(0);
    expect(await t.db.select().from(reviewDecisions)).toHaveLength(0);
    const queued = await t.db.select().from(storageDeletions);
    expect(queued.map((q) => q.storagePath).sort()).toEqual(paths);
    expect(queued.every((q) => q.attempts === 0)).toBe(true);

    // Nothing of the person is left behind, so the same email and mobile can be used again.
    const [row] = (await t.pg.query<{ n: number }>("SELECT count(*)::int AS n FROM profiles WHERE id = $1", [s.accountId])).rows;
    expect(row.n).toBe(0);
    const again = await t.createAuthUser(s.email);
    await t.db.insert(profiles).values({ id: again, fullName: "Mona Ali", email: s.email, mobile: "+201012340000", role: "client", preferredLanguage: "ar", termsAcceptedAt: T0 });
    expect(await count("profiles")).toBeGreaterThanOrEqual(1);
  });

  it("leaves an account that is still inside its 7 days, and a confirmed one, untouched", async () => {
    const fresh = await seedApplicant(t, { status: "awaiting_email" });
    const confirmed = await seedApplicant(t, { status: "under_review" });
    await ageAccount(fresh.accountId, 6);
    await ageAccount(confirmed.accountId, 30);
    await t.pg.query("UPDATE auth.users SET email_confirmed_at = now() WHERE id = $1", [confirmed.accountId]);

    await t.pg.query(UNCONFIRMED_PURGE_STATEMENT);

    expect(await count("professional_applications")).toBe(2);
    expect(await count("application_documents")).toBe(4);
    expect(await count("storage_deletions")).toBe(0);
  });

  it("does not change the purge SQL: the statement is still the slice 002 one", () => {
    expect(UNCONFIRMED_PURGE_STATEMENT).toBe("DELETE FROM auth.users WHERE email_confirmed_at IS NULL AND created_at < now() - interval '7 days'");
  });
});
