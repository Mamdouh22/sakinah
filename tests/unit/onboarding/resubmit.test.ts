import { and, eq, isNull } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { applicationDocuments, applicationVersions, pendingUploads, professionalApplications, reviewDecisions } from "@/lib/db/schema";
import { resubmitCore, type ResubmitDeps } from "@/lib/onboarding/resubmit";
import { InMemoryDocumentStorage } from "@/lib/onboarding/storage";
import { uploadCore } from "@/lib/onboarding/uploads";
import { createTestDb, type TestDb } from "../db/harness";
import { resetOnboarding, seedApplicant, seedDecision, T0 } from "./seed";

/** resubmitApplication (contracts/application-actions.md): the applicant answers "needs more information". */
let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

const SECRET = "test-secret-not-real";
const LATER = new Date("2026-12-14T09:00:00Z");
const jpg = () => Uint8Array.from([0xff, 0xd8, 0xff, 9, 9, 9, 9, 9]);
let storage: InMemoryDocumentStorage;

beforeEach(async () => {
  storage = new InMemoryDocumentStorage();
  await resetOnboarding(t);
});

const deps = (accountId: string, role: NonNullable<ResubmitDeps["account"]>["role"] = "applicant"): ResubmitDeps => ({ db: t.db, now: () => LATER, account: { id: accountId, role } });

/** A file the signed-in applicant uploads for their own application, through the real upload core. */
async function upload(accountId: string, applicationId: string, kind: "identity" | "certificate") {
  const r = await uploadCore({ db: t.db, storage, hmacSecret: SECRET, now: () => LATER, originAddress: "198.51.100.7", account: { id: accountId, role: "applicant" } }, { bytes: jpg(), kind, applicationId });
  if (!r.ok) throw new Error(`upload failed: ${r.code}`);
  return r.uploadId;
}

async function needsInfo(certificates = 1) {
  const s = await seedApplicant(t, { status: "needs_info", storage, certificates });
  await seedDecision(t, s.applicationId!, "needs_info", "Please send a clearer scan of the identity document.");
  return s;
}

describe("who may resubmit", () => {
  it("accepts role applicant, latest application needs_info, same application id", async () => {
    const s = await needsInfo();
    const result = await resubmitCore(deps(s.accountId), { applicationId: s.applicationId, fullName: "Mona Ali Hassan" });
    expect(result).toEqual({ ok: true });
  });

  it("under review gives application.notEditable and changes nothing", async () => {
    const s = await seedApplicant(t, { status: "under_review" });
    const result = await resubmitCore(deps(s.accountId), { applicationId: s.applicationId, fullName: "Someone Else" });
    expect(result).toEqual({ ok: false, code: "application.notEditable" });
    expect(await t.db.select().from(applicationVersions).where(eq(applicationVersions.applicationId, s.applicationId!))).toHaveLength(1);
  });

  it.each(["rejected", "client", "professional", "admin"] as const)("role %s is refused", async (role) => {
    const s = await seedApplicant(t, { role, status: "needs_info" });
    expect(await resubmitCore(deps(s.accountId, role), { applicationId: s.applicationId })).toEqual({ ok: false, code: "application.notEditable" });
  });

  it("another application id is refused", async () => {
    const s = await needsInfo();
    expect(await resubmitCore(deps(s.accountId), { applicationId: crypto.randomUUID() })).toEqual({ ok: false, code: "application.notEditable" });
  });

  it("an applicant with no application is refused", async () => {
    const s = await seedApplicant(t, { status: null });
    expect(await resubmitCore(deps(s.accountId), { applicationId: crypto.randomUUID() })).toEqual({ ok: false, code: "application.notEditable" });
  });

  it("cannot be done twice: the second request finds the application under review", async () => {
    const s = await needsInfo();
    expect(await resubmitCore(deps(s.accountId), { applicationId: s.applicationId, fullName: "Mona Bahaa" })).toEqual({ ok: true });
    expect(await resubmitCore(deps(s.accountId), { applicationId: s.applicationId, fullName: "Mona Cairo" })).toEqual({ ok: false, code: "application.notEditable" });
  });
});

describe("what a resubmit writes", () => {
  it("adds version 2 with the changed fields, keeps the unchanged ones, goes back to under_review, keeps the decision", async () => {
    const s = await needsInfo();
    const result = await resubmitCore(deps(s.accountId), { applicationId: s.applicationId, fullName: "Mona Ali Hassan", yearsOfExperience: "9", specialties: ["family_therapy"], licenceNumber: "psy-777" });
    expect(result).toEqual({ ok: true });

    const [app] = await t.db.select().from(professionalApplications).where(eq(professionalApplications.id, s.applicationId!));
    expect(app.status).toBe("under_review");
    expect(app.currentVersion).toBe(2);
    expect(app.updatedAt.toISOString()).toBe(LATER.toISOString());

    const versions = await t.db.select().from(applicationVersions).where(eq(applicationVersions.applicationId, s.applicationId!)).orderBy(applicationVersions.versionNo);
    expect(versions).toHaveLength(2);
    expect(versions[0]).toMatchObject({ fullName: "Mona Ali", yearsOfExperience: 7, licenceNumber: "PSY-12345" });
    expect(versions[1]).toMatchObject({ versionNo: 2, fullName: "Mona Ali Hassan", yearsOfExperience: 9, specialtyCodes: ["family_therapy"], licenceNumber: "PSY-777" });
    expect(versions[1].submittedAt.toISOString()).toBe(LATER.toISOString());
    // The terms were accepted at the first submission and stay that way.
    expect(versions[1].termsAcceptedAt.toISOString()).toBe(T0.toISOString());

    const decisions = await t.db.select().from(reviewDecisions).where(eq(reviewDecisions.applicationId, s.applicationId!));
    expect(decisions).toHaveLength(1);
    expect(decisions[0].reason).toBe("Please send a clearer scan of the identity document.");
  });

  it("a field that is left out stays as it was; an empty licence number removes it", async () => {
    const s = await needsInfo();
    await resubmitCore(deps(s.accountId), { applicationId: s.applicationId, licenceNumber: "" });
    const [v2] = await t.db.select().from(applicationVersions).where(and(eq(applicationVersions.applicationId, s.applicationId!), eq(applicationVersions.versionNo, 2)));
    expect(v2).toMatchObject({ fullName: "Mona Ali", yearsOfExperience: 7, licenceNumber: null });
  });

  it("a replaced identity document gets removed_in_version, its file stays, and the new one is current", async () => {
    const s = await needsInfo();
    const newId = await upload(s.accountId, s.applicationId!, "identity");
    expect(await resubmitCore(deps(s.accountId), { applicationId: s.applicationId, identityUploadId: newId })).toEqual({ ok: true });

    const old = (await t.db.select().from(applicationDocuments).where(eq(applicationDocuments.id, s.documentIds.identity)))[0];
    expect(old.removedInVersion).toBe(2);
    expect(storage.files.has(old.storagePath)).toBe(true);
    const current = await t.db.select().from(applicationDocuments).where(and(eq(applicationDocuments.applicationId, s.applicationId!), eq(applicationDocuments.kind, "identity"), isNull(applicationDocuments.removedInVersion)));
    expect(current.map((d) => d.id)).toEqual([newId]);
    expect(current[0].addedInVersion).toBe(2);
  });

  it("adds a certificate and removes one", async () => {
    const s = await needsInfo(2);
    const added = await upload(s.accountId, s.applicationId!, "certificate");
    const gone = s.documentIds.certificates[0];
    expect(await resubmitCore(deps(s.accountId), { applicationId: s.applicationId, certificateUploadIds: [added], removeDocumentIds: [gone] })).toEqual({ ok: true });
    const current = await t.db.select().from(applicationDocuments).where(and(eq(applicationDocuments.applicationId, s.applicationId!), isNull(applicationDocuments.removedInVersion)));
    expect(current.map((d) => d.id).sort()).toEqual([s.documentIds.identity, s.documentIds.certificates[1], added].sort());
    expect((await t.db.select().from(applicationDocuments).where(eq(applicationDocuments.id, gone)))[0].removedInVersion).toBe(2);
  });

  it("the uploads are claimed once", async () => {
    const s = await needsInfo();
    const newId = await upload(s.accountId, s.applicationId!, "identity");
    await resubmitCore(deps(s.accountId), { applicationId: s.applicationId, identityUploadId: newId });
    const [row] = await t.db.select().from(pendingUploads).where(eq(pendingUploads.id, newId));
    expect(row.claimedAt).not.toBeNull();
  });
});

describe("refusals change nothing", () => {
  it("a field that breaks a rule gives a field error and no new version", async () => {
    const s = await needsInfo();
    const result = await resubmitCore(deps(s.accountId), { applicationId: s.applicationId, yearsOfExperience: "99", licenceNumber: "bad number", specialties: [] });
    expect(result.ok).toBe(false);
    if (result.ok || result.code !== "invalid") throw new Error("expected invalid");
    expect(Object.keys(result.fieldErrors).sort()).toEqual(["licenceNumber", "specialties", "yearsOfExperience"]);
    expect(await t.db.select().from(applicationVersions).where(eq(applicationVersions.applicationId, s.applicationId!))).toHaveLength(1);
    expect((await t.db.select().from(professionalApplications).where(eq(professionalApplications.id, s.applicationId!)))[0].status).toBe("needs_info");
  });

  it("an upload that is not this account's is not claimable and nothing changes", async () => {
    const s = await needsInfo();
    const other = await needsInfo();
    const foreign = await upload(other.accountId, other.applicationId!, "identity");
    const result = await resubmitCore(deps(s.accountId), { applicationId: s.applicationId, identityUploadId: foreign });
    expect(result.ok).toBe(false);
    expect((await t.db.select().from(applicationVersions).where(eq(applicationVersions.applicationId, s.applicationId!))).length).toBe(1);
  });

  it("removing the identity document without sending a new one is refused", async () => {
    const s = await needsInfo();
    const result = await resubmitCore(deps(s.accountId), { applicationId: s.applicationId, removeDocumentIds: [s.documentIds.identity] });
    expect(result).toMatchObject({ ok: false, code: "invalid", fieldErrors: { identity: "file.required" } });
  });

  it("more than five certificates in the end is refused", async () => {
    const s = await needsInfo(5);
    const extra = await upload(s.accountId, s.applicationId!, "certificate");
    const result = await resubmitCore(deps(s.accountId), { applicationId: s.applicationId, certificateUploadIds: [extra] });
    expect(result).toMatchObject({ ok: false, code: "invalid", fieldErrors: { certificates: "certificates.tooMany" } });
  });

  it("a document id of another application cannot be removed", async () => {
    const s = await needsInfo();
    const other = await needsInfo();
    const result = await resubmitCore(deps(s.accountId), { applicationId: s.applicationId, removeDocumentIds: [other.documentIds.certificates[0]] });
    expect(result.ok).toBe(false);
    expect((await t.db.select().from(applicationDocuments).where(eq(applicationDocuments.id, other.documentIds.certificates[0])))[0].removedInVersion).toBeNull();
  });
});

describe("email and mobile are not editable (owner decision 4)", () => {
  it("a request that carries an email or a mobile field changes neither", async () => {
    const s = await needsInfo();
    const before = await t.pg.query<{ email: string; mobile: string }>("SELECT email, mobile FROM profiles WHERE id = $1", [s.accountId]);
    const result = await resubmitCore(deps(s.accountId), { applicationId: s.applicationId, fullName: "Mona Ali Hassan", email: "new@example.test", mobile: "01099999999", role: "professional", status: "approved" });
    expect(result).toEqual({ ok: true });
    const after = await t.pg.query<{ email: string; mobile: string; role: string; full_name: string }>("SELECT email, mobile, role, full_name FROM profiles WHERE id = $1", [s.accountId]);
    expect(after.rows[0].email).toBe(before.rows[0].email);
    expect(after.rows[0].mobile).toBe(before.rows[0].mobile);
    expect(after.rows[0].role).toBe("applicant");
    const authRow = await t.pg.query<{ email: string }>("SELECT email FROM auth.users WHERE id = $1", [s.accountId]);
    expect(authRow.rows[0].email).toBe(s.email);
  });

  it("the name change is also written to the profile so the shell shows it", async () => {
    const s = await needsInfo();
    await resubmitCore(deps(s.accountId), { applicationId: s.applicationId, fullName: "Mona Ali Hassan" });
    const row = await t.pg.query<{ full_name: string }>("SELECT full_name FROM profiles WHERE id = $1", [s.accountId]);
    expect(row.rows[0].full_name).toBe("Mona Ali Hassan");
  });
});
