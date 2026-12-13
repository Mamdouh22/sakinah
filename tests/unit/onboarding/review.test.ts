import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { applicationVersions, professionalAccounts, professionalApplications, profiles, reviewDecisions } from "@/lib/db/schema";
import { decideCore, type ReviewDeps } from "@/lib/onboarding/review";
import { createTestDb, type TestDb } from "../db/harness";
import { resetOnboarding, seedAdmin, seedApplicant, seedDecision } from "./seed";

/** decideApplication (contracts/application-actions.md): the admin approves, asks for more information, or rejects. */
let t: TestDb;
let adminId: string;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

const DECIDED = new Date("2026-12-14T11:00:00Z");
const GOOD_REASON = "Please send a clearer scan of the identity document.";

beforeEach(async () => {
  await resetOnboarding(t);
  adminId = await seedAdmin(t);
});

const deps = (): ReviewDeps => ({ db: t.db, now: () => DECIDED, adminId });

/** A complete request for the application, with any field changed. */
const request = (applicationId: string | null, over: Record<string, unknown> = {}) => ({ applicationId, versionNo: 1, decision: "approve", identityCheck: true, licenceCheck: true, ...over });

async function state(accountId: string, applicationId: string) {
  const [profile] = await t.db.select().from(profiles).where(eq(profiles.id, accountId));
  const [application] = await t.db.select().from(professionalApplications).where(eq(professionalApplications.id, applicationId));
  const decisions = await t.db.select().from(reviewDecisions).where(eq(reviewDecisions.applicationId, applicationId));
  const approvals = await t.db.select().from(professionalAccounts).where(eq(professionalAccounts.accountId, accountId));
  return { role: profile.role, status: application.status, decidedAt: application.decidedAt, currentVersion: application.currentVersion, decisions, approvals };
}

describe("approve", () => {
  it("needs the identity check", async () => {
    const s = await seedApplicant(t);
    for (const identityCheck of [false, undefined, "no", 0]) {
      const result = await decideCore(deps(), request(s.applicationId, { identityCheck }));
      expect(result).toEqual({ ok: false, code: "review.identityCheckRequired" });
    }
    const after = await state(s.accountId, s.applicationId!);
    expect(after).toMatchObject({ role: "applicant", status: "under_review", decidedAt: null });
    expect(after.decisions).toHaveLength(0);
    expect(after.approvals).toHaveLength(0);
  });

  it("does not need the licence check: an entered licence number with the box unticked is allowed", async () => {
    const s = await seedApplicant(t);
    expect(await decideCore(deps(), request(s.applicationId, { licenceCheck: false }))).toEqual({ ok: true });
    const after = await state(s.accountId, s.applicationId!);
    expect(after.decisions[0]).toMatchObject({ decision: "approve", identityCheck: true, licenceCheck: false });
    expect(after.role).toBe("professional");
  });

  it("records no licence check when the version has no licence number, whatever was sent", async () => {
    const s = await seedApplicant(t);
    await t.db.update(applicationVersions).set({ licenceNumber: null }).where(eq(applicationVersions.applicationId, s.applicationId!));
    expect(await decideCore(deps(), request(s.applicationId, { licenceCheck: true }))).toEqual({ ok: true });
    expect((await state(s.accountId, s.applicationId!)).decisions[0].licenceCheck).toBeNull();
  });

  it("writes the decision, the status, the role, the professional account and the decision time in one go", async () => {
    const s = await seedApplicant(t);
    expect(await decideCore(deps(), request(s.applicationId))).toEqual({ ok: true });
    const after = await state(s.accountId, s.applicationId!);
    expect(after.role).toBe("professional");
    expect(after.status).toBe("approved");
    expect(after.decidedAt?.toISOString()).toBe(DECIDED.toISOString());
    expect(after.decisions).toHaveLength(1);
    expect(after.decisions[0]).toMatchObject({ decision: "approve", versionNo: 1, reason: null, identityCheck: true, licenceCheck: true, decidedBy: adminId });
    expect(after.decisions[0].decidedAt.toISOString()).toBe(DECIDED.toISOString());
    expect(after.approvals).toHaveLength(1);
    expect(after.approvals[0].approvalDecisionId).toBe(after.decisions[0].id);
    expect(after.approvals[0].approvedAt.toISOString()).toBe(DECIDED.toISOString());
    expect(after.approvals[0].suspendedAt).toBeNull();
    expect(after.approvals[0].licenceRevokedAt).toBeNull();
  });

  it("ignores a reason (an approval has none)", async () => {
    const s = await seedApplicant(t);
    expect(await decideCore(deps(), request(s.applicationId, { reason: "Looks fine to me." }))).toEqual({ ok: true });
    expect((await state(s.accountId, s.applicationId!)).decisions[0].reason).toBeNull();
  });

  it("a forced failure part-way changes nothing", async () => {
    const s = await seedApplicant(t);
    // This account already has a professional account row, so the last write of an approval fails after the decision,
    // the status and the role were written inside the transaction.
    const earlier = crypto.randomUUID();
    await t.db.insert(professionalApplications).values({ id: earlier, accountId: s.accountId, professionalType: "therapist", status: "rejected", currentVersion: 1, createdAt: new Date("2026-11-01T10:00:00Z") });
    await t.db.insert(applicationVersions).values({ applicationId: earlier, versionNo: 1, fullName: "Mona Ali", yearsOfExperience: 7, specialtyCodes: ["individual_therapy"], licenceNumber: null, termsAcceptedAt: DECIDED, submittedAt: DECIDED });
    await seedDecision(t, earlier, "approve", null);
    const [old] = await t.db.select().from(reviewDecisions).where(eq(reviewDecisions.applicationId, earlier));
    await t.db.insert(professionalAccounts).values({ accountId: s.accountId, approvalDecisionId: old.id, approvedAt: DECIDED });

    expect(await decideCore(deps(), request(s.applicationId))).toEqual({ ok: false, code: "review.tryAgain" });
    const after = await state(s.accountId, s.applicationId!);
    expect(after).toMatchObject({ role: "applicant", status: "under_review", decidedAt: null });
    expect(after.decisions).toHaveLength(0);
    expect(after.approvals).toHaveLength(1);
    expect(after.approvals[0].approvalDecisionId).toBe(old.id);
  });
});

describe("needs more information and reject", () => {
  it.each(["needs_info", "reject"] as const)("%s needs a reason of 10 to 500 characters", async (decision) => {
    const s = await seedApplicant(t);
    expect(await decideCore(deps(), request(s.applicationId, { decision, reason: "" }))).toEqual({ ok: false, code: "reason.tooShort", field: "reason" });
    expect(await decideCore(deps(), request(s.applicationId, { decision, reason: "too short" }))).toEqual({ ok: false, code: "reason.tooShort", field: "reason" });
    expect(await decideCore(deps(), request(s.applicationId, { decision, reason: "x".repeat(501) }))).toEqual({ ok: false, code: "reason.tooLong", field: "reason" });
    expect(await decideCore(deps(), request(s.applicationId, { decision }))).toMatchObject({ ok: false, code: "reason.tooShort" });
    expect((await state(s.accountId, s.applicationId!)).decisions).toHaveLength(0);
    // The limits themselves are allowed.
    expect(await decideCore(deps(), request(s.applicationId, { decision, reason: "x".repeat(10) }))).toEqual({ ok: true });
  });

  it("accepts exactly 500 characters", async () => {
    const s = await seedApplicant(t);
    expect(await decideCore(deps(), request(s.applicationId, { decision: "reject", reason: "y".repeat(500) }))).toEqual({ ok: true });
  });

  it("needs_info keeps the role applicant, sets the status, stores the reason and leaves no decision time", async () => {
    const s = await seedApplicant(t);
    expect(await decideCore(deps(), request(s.applicationId, { decision: "needs_info", identityCheck: false, reason: GOOD_REASON }))).toEqual({ ok: true });
    const after = await state(s.accountId, s.applicationId!);
    expect(after).toMatchObject({ role: "applicant", status: "needs_info", decidedAt: null });
    expect(after.decisions[0]).toMatchObject({ decision: "needs_info", reason: GOOD_REASON, identityCheck: false, decidedBy: adminId });
    expect(after.approvals).toHaveLength(0);
  });

  it("reject sets the role rejected, keeps the account, stores the reason and the decision time", async () => {
    const s = await seedApplicant(t);
    expect(await decideCore(deps(), request(s.applicationId, { decision: "reject", reason: GOOD_REASON }))).toEqual({ ok: true });
    const after = await state(s.accountId, s.applicationId!);
    expect(after).toMatchObject({ role: "rejected", status: "rejected" });
    expect(after.decidedAt?.toISOString()).toBe(DECIDED.toISOString());
    expect(after.decisions[0]).toMatchObject({ decision: "reject", reason: GOOD_REASON });
    expect(after.approvals).toHaveLength(0);
    const [profile] = await t.db.select().from(profiles).where(eq(profiles.id, s.accountId));
    expect(profile).toBeDefined();
  });

  it("shows the reason exactly as written (only the ends are trimmed)", async () => {
    const s = await seedApplicant(t);
    const written = "الشهادة غير واضحة.\nيرجى رفع نسخة أوضح.";
    expect(await decideCore(deps(), request(s.applicationId, { decision: "needs_info", reason: `  ${written}  ` }))).toEqual({ ok: true });
    expect((await state(s.accountId, s.applicationId!)).decisions[0].reason).toBe(written);
  });
});

describe("exactly once", () => {
  it("a second decision on the same version is refused and the first stands", async () => {
    const s = await seedApplicant(t);
    expect(await decideCore(deps(), request(s.applicationId))).toEqual({ ok: true });
    expect(await decideCore(deps(), request(s.applicationId, { decision: "reject", reason: GOOD_REASON }))).toEqual({ ok: false, code: "review.alreadyDecided" });
    const after = await state(s.accountId, s.applicationId!);
    expect(after).toMatchObject({ role: "professional", status: "approved" });
    expect(after.decisions).toHaveLength(1);
    expect(after.decisions[0].decision).toBe("approve");
  });

  it("two admin windows deciding at once: one wins, the other is told it was already decided", async () => {
    const s = await seedApplicant(t);
    const other = await seedAdmin(t);
    const results = await Promise.all([
      decideCore(deps(), request(s.applicationId)),
      decideCore({ ...deps(), adminId: other }, request(s.applicationId, { decision: "reject", reason: GOOD_REASON })),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([{ ok: false, code: "review.alreadyDecided" }]);
    expect((await state(s.accountId, s.applicationId!)).decisions).toHaveLength(1);
  });

  it("a stale version number is refused", async () => {
    const s = await seedApplicant(t);
    // The applicant resubmitted while the admin had version 1 open: the application is now at version 2.
    await t.db.insert(applicationVersions).values({ applicationId: s.applicationId!, versionNo: 2, fullName: "Mona Ali", yearsOfExperience: 8, specialtyCodes: ["individual_therapy"], licenceNumber: "PSY-12345", termsAcceptedAt: DECIDED, submittedAt: DECIDED });
    await t.db.update(professionalApplications).set({ currentVersion: 2 }).where(eq(professionalApplications.id, s.applicationId!));
    expect(await decideCore(deps(), request(s.applicationId, { versionNo: 1 }))).toEqual({ ok: false, code: "review.alreadyDecided" });
    expect((await state(s.accountId, s.applicationId!)).decisions).toHaveLength(0);
    expect(await decideCore(deps(), request(s.applicationId, { versionNo: 2 }))).toEqual({ ok: true });
  });

  it("each version can have its own decision: needs_info on version 1, approval on version 2", async () => {
    const s = await seedApplicant(t);
    expect(await decideCore(deps(), request(s.applicationId, { decision: "needs_info", reason: GOOD_REASON }))).toEqual({ ok: true });
    // The applicant's resubmit (Stage 4) is a new version and back to under review.
    await t.db.insert(applicationVersions).values({ applicationId: s.applicationId!, versionNo: 2, fullName: "Mona Ali", yearsOfExperience: 7, specialtyCodes: ["individual_therapy"], licenceNumber: "PSY-12345", termsAcceptedAt: DECIDED, submittedAt: DECIDED });
    await t.db.update(professionalApplications).set({ currentVersion: 2, status: "under_review" }).where(eq(professionalApplications.id, s.applicationId!));
    expect(await decideCore(deps(), request(s.applicationId, { versionNo: 2 }))).toEqual({ ok: true });
    const after = await state(s.accountId, s.applicationId!);
    expect(after.decisions.map((d) => [d.versionNo, d.decision]).sort()).toEqual([[1, "needs_info"], [2, "approve"]]);
    expect(after.role).toBe("professional");
  });

  it.each(["needs_info", "approved", "rejected"] as const)("an application that is %s is refused", async (status) => {
    const s = await seedApplicant(t, { status });
    expect(await decideCore(deps(), request(s.applicationId))).toEqual({ ok: false, code: "review.alreadyDecided" });
    expect((await state(s.accountId, s.applicationId!)).decisions).toHaveLength(0);
  });

  it("an application whose email is not confirmed is not reviewable", async () => {
    const s = await seedApplicant(t, { status: "awaiting_email" });
    expect(await decideCore(deps(), request(s.applicationId))).toEqual({ ok: false, code: "review.notReviewable" });
    expect(await state(s.accountId, s.applicationId!)).toMatchObject({ role: "applicant", status: "awaiting_email", decisions: [] });
  });

  it("an unknown or malformed application id is not reviewable", async () => {
    expect(await decideCore(deps(), request(crypto.randomUUID()))).toEqual({ ok: false, code: "review.notReviewable" });
    expect(await decideCore(deps(), request("not-a-uuid"))).toEqual({ ok: false, code: "review.notReviewable" });
    expect(await decideCore(deps(), request(null))).toEqual({ ok: false, code: "review.notReviewable" });
  });

  it("an unknown decision or version is not reviewable", async () => {
    const s = await seedApplicant(t);
    expect(await decideCore(deps(), request(s.applicationId, { decision: "promote" }))).toEqual({ ok: false, code: "review.notReviewable" });
    expect(await decideCore(deps(), request(s.applicationId, { versionNo: "one" }))).toEqual({ ok: false, code: "review.notReviewable" });
    expect((await state(s.accountId, s.applicationId!)).decisions).toHaveLength(0);
  });
});

describe("who decided, and what cannot be changed", () => {
  it("the deciding admin comes from the session, never from the request", async () => {
    const s = await seedApplicant(t);
    const stranger = await seedAdmin(t);
    expect(await decideCore(deps(), request(s.applicationId, { decidedBy: stranger, adminId: stranger, role: "admin" }))).toEqual({ ok: true });
    expect((await state(s.accountId, s.applicationId!)).decisions[0].decidedBy).toBe(adminId);
  });

  it("a role or status sent in the request changes nothing", async () => {
    const s = await seedApplicant(t);
    expect(await decideCore(deps(), request(s.applicationId, { decision: "reject", reason: GOOD_REASON, role: "professional", status: "approved", accountId: crypto.randomUUID() }))).toEqual({ ok: true });
    expect(await state(s.accountId, s.applicationId!)).toMatchObject({ role: "rejected", status: "rejected" });
  });

  it("a stored decision cannot be edited", async () => {
    const s = await seedApplicant(t);
    await decideCore(deps(), request(s.applicationId));
    await expect(t.pg.exec("UPDATE review_decisions SET decision = 'reject', reason = 'A changed mind about it.'")).rejects.toThrow();
    expect((await state(s.accountId, s.applicationId!)).decisions[0].decision).toBe("approve");
  });
});
