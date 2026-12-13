import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { applicationDocuments, applicationVersions, professionalApplications, profiles, reviewDecisions } from "@/lib/db/schema";
import { reapplyCore, type ReapplyDeps } from "@/lib/onboarding/reapply";
import { InMemoryDocumentStorage } from "@/lib/onboarding/storage";
import { uploadCore } from "@/lib/onboarding/uploads";
import { createTestDb, type TestDb } from "../db/harness";
import { resetOnboarding, seedApplicant, seedDecision } from "./seed";

/** reapplyApplication (contracts/application-actions.md, FR-024, FR-025): a rejected person applies again. */
let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

const SECRET = "test-secret-not-real";
let clock = new Date("2026-12-14T09:00:00Z");
const jpg = () => Uint8Array.from([0xff, 0xd8, 0xff, 4, 4, 4, 4, 4]);
let storage: InMemoryDocumentStorage;

beforeEach(async () => {
  storage = new InMemoryDocumentStorage();
  clock = new Date("2026-12-14T09:00:00Z");
  await resetOnboarding(t);
});

const deps = (accountId: string, role: NonNullable<ReapplyDeps["account"]>["role"] = "rejected"): ReapplyDeps => ({
  db: t.db,
  hmacSecret: SECRET,
  now: () => clock,
  originAddress: "203.0.113.5",
  account: { id: accountId, role },
});

async function upload(accountId: string, applicationId: string, kind: "identity" | "certificate") {
  const r = await uploadCore({ db: t.db, storage, hmacSecret: SECRET, now: () => clock, originAddress: "198.51.100.7", account: { id: accountId, role: "rejected" } }, { bytes: jpg(), kind, applicationId });
  if (!r.ok) throw new Error(`upload failed: ${r.code}`);
  return r.uploadId;
}

async function form(accountId: string, over: Record<string, unknown> = {}) {
  const applicationId = crypto.randomUUID();
  return {
    professionalType: "therapist",
    specialties: ["couples_therapy"],
    yearsOfExperience: "8",
    licenceNumber: "psy-4321",
    acceptTerms: "on",
    applicationId,
    identityUploadId: await upload(accountId, applicationId, "identity"),
    certificateUploadIds: [await upload(accountId, applicationId, "certificate")],
    ...over,
  };
}

async function rejectedAccount() {
  const s = await seedApplicant(t, { role: "rejected", status: "rejected" });
  await seedDecision(t, s.applicationId!, "reject", "The licence could not be verified.");
  return s;
}

describe("who may reapply", () => {
  it("a rejected account with no open application: a new application, reviewable at once, role back to applicant", async () => {
    const s = await rejectedAccount();
    const input = await form(s.accountId);
    expect(await reapplyCore(deps(s.accountId), input)).toEqual({ ok: true });

    const apps = await t.db.select().from(professionalApplications).where(eq(professionalApplications.accountId, s.accountId));
    expect(apps).toHaveLength(2);
    const fresh = apps.find((a) => a.id === input.applicationId)!;
    expect(fresh).toMatchObject({ status: "under_review", currentVersion: 1, professionalType: "therapist" });
    expect(fresh.reviewableAt?.toISOString()).toBe(clock.toISOString());

    const [v] = await t.db.select().from(applicationVersions).where(eq(applicationVersions.applicationId, fresh.id));
    // The account's own name is used: account details are not asked again.
    expect(v).toMatchObject({ versionNo: 1, fullName: "Mona Ali", yearsOfExperience: 8, specialtyCodes: ["couples_therapy"], licenceNumber: "PSY-4321" });
    expect(v.termsAcceptedAt.toISOString()).toBe(clock.toISOString());
    const docs = await t.db.select().from(applicationDocuments).where(eq(applicationDocuments.applicationId, fresh.id));
    expect(docs.map((d) => d.kind).sort()).toEqual(["certificate", "identity"]);
    const [p] = await t.db.select().from(profiles).where(eq(profiles.id, s.accountId));
    expect(p.role).toBe("applicant");
  });

  it("earlier applications, their documents and their reasons stay", async () => {
    const s = await rejectedAccount();
    await reapplyCore(deps(s.accountId), await form(s.accountId));
    expect((await t.db.select().from(professionalApplications).where(eq(professionalApplications.id, s.applicationId!)))[0].status).toBe("rejected");
    const reasons = await t.db.select().from(reviewDecisions).where(eq(reviewDecisions.applicationId, s.applicationId!));
    expect(reasons.map((r) => r.reason)).toEqual(["The licence could not be verified."]);
    expect(await t.db.select().from(applicationDocuments).where(eq(applicationDocuments.applicationId, s.applicationId!))).toHaveLength(2);
  });

  it.each(["applicant", "professional", "client", "admin"] as const)("role %s is refused and nothing is created (FR-025)", async (role) => {
    const s = await seedApplicant(t, { role, status: role === "applicant" ? "needs_info" : null });
    const input = await form(s.accountId);
    expect(await reapplyCore(deps(s.accountId, role), input)).toEqual({ ok: false, code: "application.notEditable" });
    const [p] = await t.db.select().from(profiles).where(eq(profiles.id, s.accountId));
    expect(p.role).toBe(role);
    expect(await t.db.select().from(professionalApplications).where(eq(professionalApplications.id, input.applicationId))).toHaveLength(0);
  });

  it("a rejected account that somehow has an open application is refused", async () => {
    const s = await rejectedAccount();
    await t.db.insert(professionalApplications).values({ accountId: s.accountId, professionalType: "therapist", status: "under_review", currentVersion: 1 });
    expect(await reapplyCore(deps(s.accountId), await form(s.accountId))).toEqual({ ok: false, code: "application.notEditable" });
  });

  it("a rejected account whose latest application is not rejected (no application at all) is refused", async () => {
    const s = await seedApplicant(t, { role: "rejected", status: null });
    expect(await reapplyCore(deps(s.accountId), await form(s.accountId))).toEqual({ ok: false, code: "application.notEditable" });
  });
});

describe("no waiting time and no attempt limit (FR-024)", () => {
  it("many attempts one after another all go through, with no wait between them", async () => {
    const s = await rejectedAccount();
    for (let attempt = 1; attempt <= 8; attempt++) {
      const result = await reapplyCore(deps(s.accountId), await form(s.accountId));
      expect(result, `attempt ${attempt}`).toEqual({ ok: true });
      // The admin rejects it again (written directly: the review screens come in Stage 5).
      const [latest] = await t.db.select().from(professionalApplications).where(and(eq(professionalApplications.accountId, s.accountId), eq(professionalApplications.status, "under_review")));
      await t.db.update(professionalApplications).set({ status: "rejected" }).where(eq(professionalApplications.id, latest.id));
      await t.db.update(profiles).set({ role: "rejected" }).where(eq(profiles.id, s.accountId));
    }
    expect(await t.db.select().from(professionalApplications).where(eq(professionalApplications.accountId, s.accountId))).toHaveLength(9);
  });

  it("a person re-trying a bad scan is not paused: a field mistake does not count against the abuse limit", async () => {
    const s = await rejectedAccount();
    for (let i = 0; i < 15; i++) {
      const bad = await reapplyCore(deps(s.accountId), await form(s.accountId, { yearsOfExperience: "999" }));
      expect(bad).toMatchObject({ ok: false, code: "invalid" });
    }
    expect(await reapplyCore(deps(s.accountId), await form(s.accountId))).toEqual({ ok: true });
  });
});

describe("what is validated", () => {
  it("application details only: a missing identity document, no specialty, no terms", async () => {
    const s = await rejectedAccount();
    const result = await reapplyCore(deps(s.accountId), await form(s.accountId, { identityUploadId: "", specialties: [], acceptTerms: "" }));
    expect(result.ok).toBe(false);
    if (result.ok || result.code !== "invalid") throw new Error("expected invalid");
    expect(Object.keys(result.fieldErrors).sort()).toEqual(["acceptTerms", "identity", "specialties"]);
    expect((await t.db.select().from(profiles).where(eq(profiles.id, s.accountId)))[0].role).toBe("rejected");
  });

  it("a request that carries a role, a status, an email or a mobile reads none of them", async () => {
    const s = await rejectedAccount();
    const input = await form(s.accountId, { role: "professional", status: "approved", email: "x@example.test", mobile: "01099999999", fullName: "Someone Else" });
    expect(await reapplyCore(deps(s.accountId), input)).toEqual({ ok: true });
    const [p] = await t.db.select().from(profiles).where(eq(profiles.id, s.accountId));
    expect(p).toMatchObject({ role: "applicant", fullName: "Mona Ali", email: s.email });
    const [fresh] = await t.db.select().from(professionalApplications).where(eq(professionalApplications.id, input.applicationId));
    expect(fresh.status).toBe("under_review");
  });

  it("a pending upload of another account is not claimable", async () => {
    const s = await rejectedAccount();
    const other = await seedApplicant(t, { role: "rejected", status: "rejected" });
    const applicationId = crypto.randomUUID();
    const foreign = await upload(other.accountId, applicationId, "identity");
    const result = await reapplyCore(deps(s.accountId), { ...(await form(s.accountId)), applicationId, identityUploadId: foreign });
    expect(result).toMatchObject({ ok: false, code: "invalid", fieldErrors: { identity: "file.required" } });
  });
});
