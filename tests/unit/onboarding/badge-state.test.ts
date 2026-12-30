import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { applicationVersions, professionalAccounts, profiles, reviewDecisions } from "@/lib/db/schema";
import { getApplicationForReview, readVerificationBadge } from "@/lib/onboarding/applications-repo";
import { createTestDb, type TestDb } from "../db/harness";
import { resetOnboarding, seedAdmin, seedApplicant, T0, type SeedStatus } from "./seed";

/**
 * US4, FR-022a, FR-022b, SC-011. The badge is never stored: it is worked out from the current rows each time it is read,
 * so a suspension or a revocation removes it on the next read with nothing else to do.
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

/** An approved professional the way the review core leaves one: the approving decision, the role and the professional_accounts row. */
async function approved(options: { licenceNumber?: string | null; licenceCheck?: boolean | null } = {}) {
  const s = await seedApplicant(t, { status: "approved" });
  const licenceNumber = options.licenceNumber === undefined ? "PSY-12345" : options.licenceNumber;
  await t.db.update(applicationVersions).set({ licenceNumber }).where(eq(applicationVersions.applicationId, s.applicationId!));
  const adminId = await seedAdmin(t);
  const [decision] = await t.db
    .insert(reviewDecisions)
    .values({ applicationId: s.applicationId!, versionNo: 1, decision: "approve", reason: null, identityCheck: true, licenceCheck: options.licenceCheck === undefined ? true : options.licenceCheck, decidedBy: adminId, decidedAt: T0 })
    .returning();
  await t.db.update(profiles).set({ role: "professional" }).where(eq(profiles.id, s.accountId));
  await t.db.insert(professionalAccounts).values({ accountId: s.accountId, approvalDecisionId: decision.id, approvedAt: T0 });
  return { ...s, adminId };
}

describe("readVerificationBadge", () => {
  it("shows the badge when a number was entered and the licence check was ticked", async () => {
    const p = await approved();
    expect(await readVerificationBadge(t.db, p.accountId)).toBe(true);
  });

  it("shows no badge when no licence number was entered", async () => {
    const p = await approved({ licenceNumber: null, licenceCheck: null });
    expect(await readVerificationBadge(t.db, p.accountId)).toBe(false);
  });

  it("shows no badge when the licence check was not ticked", async () => {
    const p = await approved({ licenceCheck: false });
    expect(await readVerificationBadge(t.db, p.accountId)).toBe(false);
  });

  it("a suspension removes the badge on the next read, and lifting it brings it back, with no other action", async () => {
    const p = await approved();
    expect(await readVerificationBadge(t.db, p.accountId)).toBe(true);
    await t.db.update(professionalAccounts).set({ suspendedAt: new Date("2026-12-14T09:00:00Z") }).where(eq(professionalAccounts.accountId, p.accountId));
    expect(await readVerificationBadge(t.db, p.accountId)).toBe(false);
    await t.db.update(professionalAccounts).set({ suspendedAt: null }).where(eq(professionalAccounts.accountId, p.accountId));
    expect(await readVerificationBadge(t.db, p.accountId)).toBe(true);
  });

  it("a licence revocation removes the badge on the next read", async () => {
    const p = await approved();
    await t.db.update(professionalAccounts).set({ licenceRevokedAt: new Date("2026-12-14T09:00:00Z") }).where(eq(professionalAccounts.accountId, p.accountId));
    expect(await readVerificationBadge(t.db, p.accountId)).toBe(false);
  });

  it("is not stored anywhere: no column of professional_accounts holds it", async () => {
    const columns = await t.pg.query<{ column_name: string }>("SELECT column_name FROM information_schema.columns WHERE table_name = 'professional_accounts'");
    expect(columns.rows.map((c) => c.column_name).sort()).toEqual(["accepts_short_notice", "account_id", "approval_decision_id", "approved_at", "bio", "booking_terms_revision", "gender", "handle", "hold_hours", "licence_revoked_at", "policy_ar", "policy_en", "price_couple_minor", "price_individual_minor", "suspended_at"]);
  });

  it.each<[string, "applicant" | "rejected" | "client", SeedStatus | null]>([
    ["an applicant under review", "applicant", "under_review"],
    ["an applicant who must send more information", "applicant", "needs_info"],
    ["a rejected account", "rejected", "rejected"],
    ["a client", "client", null],
  ])("%s has no professional_accounts row and can never show a badge", async (_label, role, status) => {
    const s = await seedApplicant(t, { role, status });
    const rows = await t.db.select().from(professionalAccounts).where(eq(professionalAccounts.accountId, s.accountId));
    expect(rows).toHaveLength(0);
    expect(await readVerificationBadge(t.db, s.accountId)).toBe(false);
  });

  it("an account that does not exist has no badge", async () => {
    expect(await readVerificationBadge(t.db, crypto.randomUUID())).toBe(false);
  });
});

describe("the admin review screen read", () => {
  it("carries the same answer for the person who owns the application", async () => {
    const p = await approved();
    const admin = { id: p.adminId, role: "admin" as const };
    expect((await getApplicationForReview(t.db, admin, p.applicationId!))!.hasVerificationBadge).toBe(true);
    await t.db.update(professionalAccounts).set({ suspendedAt: T0 }).where(eq(professionalAccounts.accountId, p.accountId));
    expect((await getApplicationForReview(t.db, admin, p.applicationId!))!.hasVerificationBadge).toBe(false);
  });

  it("is false for an application still under review", async () => {
    const s = await seedApplicant(t, { status: "under_review" });
    const adminId = await seedAdmin(t);
    expect((await getApplicationForReview(t.db, { id: adminId, role: "admin" }, s.applicationId!))!.hasVerificationBadge).toBe(false);
  });
});
