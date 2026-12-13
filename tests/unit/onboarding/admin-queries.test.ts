import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { applicationDocuments, applicationVersions, professionalApplications } from "@/lib/db/schema";
import { getApplicationForReview, listApplications, NotAdminError } from "@/lib/onboarding/applications-repo";
import { createTestDb, type TestDb } from "../db/harness";
import { resetOnboarding, seedAdmin, seedApplicant, seedDecision, T0, type SeedStatus } from "./seed";

/** listApplications and getApplicationForReview: the admin's two read paths (contracts/application-actions.md). */
let t: TestDb;
let admin: { id: string; role: "admin" };
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

beforeEach(async () => {
  await resetOnboarding(t);
  admin = { id: await seedAdmin(t), role: "admin" };
});

const at = (hours: number) => new Date(T0.getTime() + hours * 3_600_000);

/** An application whose email was confirmed `hours` after T0. */
async function seed(status: SeedStatus, hours = 0) {
  const s = await seedApplicant(t, { status });
  if (status !== "awaiting_email") await t.db.update(professionalApplications).set({ reviewableAt: at(hours) }).where(eq(professionalApplications.id, s.applicationId!));
  return s;
}

describe("listApplications", () => {
  it("leaves out applications whose email is not confirmed", async () => {
    await seed("awaiting_email");
    const shown = await seed("under_review");
    const rows = await listApplications(t.db, admin);
    expect(rows.map((r) => r.id)).toEqual([shown.applicationId]);
  });

  it("puts under review first, and the oldest reviewable_at first", async () => {
    const newer = await seed("under_review", 5);
    const needsInfo = await seed("needs_info", 0);
    const older = await seed("under_review", 2);
    const rejected = await seed("rejected", 1);
    const approved = await seed("approved", 3);
    const rows = await listApplications(t.db, admin);
    expect(rows.map((r) => r.id)).toEqual([older.applicationId, newer.applicationId, needsInfo.applicationId, rejected.applicationId, approved.applicationId]);
  });

  it("filters by status", async () => {
    const review = await seed("under_review");
    await seed("needs_info");
    await seed("rejected");
    expect((await listApplications(t.db, admin, { status: "under_review" })).map((r) => r.id)).toEqual([review.applicationId]);
    expect((await listApplications(t.db, admin, { status: "approved" }))).toEqual([]);
    expect(await listApplications(t.db, admin)).toHaveLength(3);
  });

  it("shows the current version's name, years, specialties and whether a licence was entered", async () => {
    const withLicence = await seed("under_review", 1);
    const without = await seed("under_review", 2);
    await t.db.update(applicationVersions).set({ licenceNumber: null }).where(eq(applicationVersions.applicationId, without.applicationId!));
    const rows = await listApplications(t.db, admin);
    expect(rows[0]).toMatchObject({ id: withLicence.applicationId, fullName: "Mona Ali", yearsOfExperience: 7, specialtyCodes: ["individual_therapy", "trauma_ptsd"], licenceEntered: true, status: "under_review", professionalType: "therapist" });
    expect(rows[1]).toMatchObject({ id: without.applicationId, licenceEntered: false });
    expect(rows[0].reviewableAt?.toISOString()).toBe(at(1).toISOString());
  });

  it("returns no documents and no licence numbers", async () => {
    await seed("under_review", 0);
    const rows = await listApplications(t.db, admin);
    const text = JSON.stringify(rows);
    expect(text).not.toContain("PSY-12345");
    expect(text).not.toMatch(/licenceNumber|licence_number|storage|documents|contentType/i);
    for (const row of rows) expect(Object.keys(row)).not.toContain("licenceNumber");
  });

  it.each(["client", "applicant", "rejected", "professional"] as const)("refuses a %s account", async (role) => {
    await seed("under_review");
    await expect(listApplications(t.db, { id: crypto.randomUUID(), role })).rejects.toBeInstanceOf(NotAdminError);
  });
});

describe("getApplicationForReview", () => {
  it("returns the details, the licence number and the licence type, and the language the applicant reads", async () => {
    const s = await seed("under_review");
    const review = await getApplicationForReview(t.db, admin, s.applicationId!);
    expect(review).not.toBeNull();
    expect(review).toMatchObject({
      id: s.applicationId,
      status: "under_review",
      currentVersion: 1,
      professionalType: "therapist",
      licenceType: "therapist",
      applicantLanguage: "ar",
      details: { fullName: "Mona Ali", yearsOfExperience: 7, specialtyCodes: ["individual_therapy", "trauma_ptsd"], licenceNumber: "PSY-12345" },
    });
    expect(review!.details.submittedAt.toISOString()).toBe(T0.toISOString());
  });

  it("returns the documents, current and replaced", async () => {
    const s = await seedApplicant(t, { status: "under_review", certificates: 2 });
    await t.db.update(applicationDocuments).set({ removedInVersion: 2 }).where(eq(applicationDocuments.id, s.documentIds.certificates[1]));
    const review = await getApplicationForReview(t.db, admin, s.applicationId!);
    expect(review!.documents.map((d) => d.id).sort()).toEqual([s.documentIds.identity, ...s.documentIds.certificates].sort());
    expect(review!.documents.filter((d) => d.replaced).map((d) => d.id)).toEqual([s.documentIds.certificates[1]]);
    expect(review!.documents.find((d) => d.id === s.documentIds.identity)).toMatchObject({ kind: "identity", contentType: "image/jpeg", sizeBytes: 300, replaced: false });
    // Current documents come first, replaced ones last.
    expect(review!.documents.at(-1)!.replaced).toBe(true);
    // Only ids and facts about the file: never a storage path.
    expect(JSON.stringify(review)).not.toContain("applications/");
  });

  it("returns the history of decisions and the count of earlier rejections", async () => {
    const s = await seed("under_review", 10);
    // The same person was rejected twice before, and asked for more information once on this application.
    for (const hours of [-48, -24]) {
      const earlier = crypto.randomUUID();
      await t.db.insert(professionalApplications).values({ id: earlier, accountId: s.accountId, professionalType: "therapist", status: "rejected", currentVersion: 1, reviewableAt: at(hours), createdAt: at(hours) });
      await t.db.insert(applicationVersions).values({ applicationId: earlier, versionNo: 1, fullName: "Mona Ali", yearsOfExperience: 5, specialtyCodes: ["individual_therapy"], licenceNumber: null, termsAcceptedAt: at(hours), submittedAt: at(hours) });
      await seedDecision(t, earlier, "reject", `Earlier reason number ${hours}.`);
    }
    await seedDecision(t, s.applicationId!, "needs_info", "Please add the licence number.");

    const review = await getApplicationForReview(t.db, admin, s.applicationId!);
    expect(review!.earlierRejections).toBe(2);
    expect(review!.earlierApplications).toHaveLength(2);
    expect(review!.earlierApplications.every((a) => a.status === "rejected")).toBe(true);
    const own = review!.decisions.filter((d) => d.current);
    expect(own).toHaveLength(1);
    expect(own[0]).toMatchObject({ decision: "needs_info", reason: "Please add the licence number.", versionNo: 1 });
    expect(review!.decisions.filter((d) => !d.current && d.decision === "reject")).toHaveLength(2);
  });

  it("counts no earlier rejection for a first application, and returns null for an unknown id", async () => {
    const s = await seed("under_review");
    expect((await getApplicationForReview(t.db, admin, s.applicationId!))!.earlierRejections).toBe(0);
    expect(await getApplicationForReview(t.db, admin, crypto.randomUUID())).toBeNull();
  });

  it("does not count this application's own rejection as an earlier one", async () => {
    const s = await seed("rejected");
    await seedDecision(t, s.applicationId!, "reject", "The licence could not be verified.");
    expect((await getApplicationForReview(t.db, admin, s.applicationId!))!.earlierRejections).toBe(0);
  });

  it.each(["client", "applicant", "rejected", "professional"] as const)("refuses a %s account", async (role) => {
    const s = await seed("under_review");
    await expect(getApplicationForReview(t.db, { id: crypto.randomUUID(), role }, s.applicationId!)).rejects.toBeInstanceOf(NotAdminError);
  });
});
