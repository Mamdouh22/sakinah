import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applicationDocuments, applicationVersions, notificationRecords, professionalApplications, profiles, reviewDecisions, storageDeletions } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "../db/harness";

// data-model.md constraints, written in drizzle/0006_onboarding_constraints_rls.sql.
let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

const NOW = new Date("2026-12-13T10:00:00Z");
let counter = 0;

async function addProfile(role: "applicant" | "admin" | "client" = "applicant") {
  const id = await t.createAuthUser();
  const n = ++counter;
  await t.db.insert(profiles).values({ id, fullName: "Mona Ahmed", email: `p${n}-${id}@example.test`, mobile: `+2010${String(n).padStart(8, "0")}`, role, preferredLanguage: "ar", termsAcceptedAt: NOW });
  return id;
}

async function addApplication(accountId: string, status: "awaiting_email" | "under_review" | "needs_info" | "rejected" | "approved" = "under_review") {
  const [row] = await t.db.insert(professionalApplications).values({ accountId, professionalType: "therapist", status }).returning();
  await t.db.insert(applicationVersions).values({ applicationId: row.id, versionNo: 1, fullName: "Mona Ahmed", yearsOfExperience: 5, specialtyCodes: ["individual_therapy"], licenceNumber: null, termsAcceptedAt: NOW, submittedAt: NOW });
  return row.id;
}

async function addDocument(applicationId: string, over: Partial<typeof applicationDocuments.$inferInsert> = {}) {
  const id = crypto.randomUUID();
  await t.db.insert(applicationDocuments).values({ id, applicationId, kind: "certificate", storagePath: `applications/${applicationId}/${id}`, contentType: "application/pdf", sizeBytes: 1000, addedInVersion: 1, ...over });
  return id;
}

const decision = (applicationId: string, decidedBy: string, over: Partial<typeof reviewDecisions.$inferInsert> = {}) => ({
  applicationId,
  versionNo: 1,
  decision: "needs_info" as const,
  reason: "Please send a clearer scan.",
  identityCheck: true,
  licenceCheck: null,
  decidedBy,
  decidedAt: NOW,
  ...over,
});

/** Runs a statement that must fail and returns the database's own message. */
async function failure(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    const e = error as { message?: string; cause?: { message?: string } };
    return `${e.message ?? ""} ${e.cause?.message ?? ""}`;
  }
  throw new Error("expected the statement to fail");
}

describe("one open application per account (FR-008)", () => {
  it("refuses a second open application and allows one after a decision", async () => {
    const account = await addProfile();
    await addApplication(account, "needs_info");
    expect(await failure(addApplication(account, "awaiting_email"))).toMatch(/professional_applications_one_open_key/);
    const other = await addProfile();
    await addApplication(other, "rejected");
    await expect(addApplication(other, "under_review")).resolves.toBeTruthy();
  });
});

describe("application versions", () => {
  it("refuses a name over 100 characters, years over 60, 0 or 6 specialties and a bad licence number", async () => {
    const id = await addApplication(await addProfile());
    const base = { applicationId: id, versionNo: 2, fullName: "Mona Ahmed", yearsOfExperience: 5, specialtyCodes: ["individual_therapy"], licenceNumber: null, termsAcceptedAt: NOW, submittedAt: NOW };
    expect(await failure(t.db.insert(applicationVersions).values({ ...base, fullName: "a".repeat(101) }))).toMatch(/application_versions_full_name_check/);
    expect(await failure(t.db.insert(applicationVersions).values({ ...base, yearsOfExperience: 61 }))).toMatch(/application_versions_years_check/);
    expect(await failure(t.db.insert(applicationVersions).values({ ...base, specialtyCodes: [] }))).toMatch(/application_versions_specialties_check/);
    expect(await failure(t.db.insert(applicationVersions).values({ ...base, specialtyCodes: ["a", "b", "c", "d", "e", "f"] }))).toMatch(/application_versions_specialties_check/);
    expect(await failure(t.db.insert(applicationVersions).values({ ...base, licenceNumber: "psy-12345" }))).toMatch(/application_versions_licence_check/);
    await expect(t.db.insert(applicationVersions).values({ ...base, fullName: "a".repeat(100), yearsOfExperience: 60, licenceNumber: "PSY-12345" })).resolves.toBeDefined();
  });
});

describe("application documents", () => {
  it("refuses a second current identity document, but allows one after the first is replaced", async () => {
    const id = await addApplication(await addProfile());
    const first = await addDocument(id, { kind: "identity" });
    expect(await failure(addDocument(id, { kind: "identity" }))).toMatch(/application_documents_one_current_identity_key/);
    await t.pg.query("UPDATE application_documents SET removed_in_version = 2 WHERE id = $1", [first]);
    await expect(addDocument(id, { kind: "identity", addedInVersion: 2 })).resolves.toBeTruthy();
  });

  it("refuses a wrong type, an empty file, a file over 4 194 304 bytes and a repeated path", async () => {
    const id = await addApplication(await addProfile());
    expect(await failure(addDocument(id, { contentType: "image/gif" }))).toMatch(/application_documents_content_type_check/);
    expect(await failure(addDocument(id, { sizeBytes: 0 }))).toMatch(/application_documents_size_check/);
    expect(await failure(addDocument(id, { sizeBytes: 4_194_305 }))).toMatch(/application_documents_size_check/);
    await expect(addDocument(id, { sizeBytes: 4_194_304 })).resolves.toBeTruthy();
    await addDocument(id, { storagePath: `applications/${id}/same` });
    expect(await failure(addDocument(id, { storagePath: `applications/${id}/same` }))).toMatch(/application_documents_storage_path_key/);
  });
});

describe("review decisions", () => {
  it("refuses a second decision for one application version, but allows one for the next version", async () => {
    const admin = await addProfile("admin");
    const id = await addApplication(await addProfile());
    await t.db.insert(reviewDecisions).values(decision(id, admin));
    expect(await failure(t.db.insert(reviewDecisions).values(decision(id, admin, { decision: "reject" })))).toMatch(/review_decisions_version_key/);
    await t.db.insert(applicationVersions).values({ applicationId: id, versionNo: 2, fullName: "Mona Ahmed", yearsOfExperience: 5, specialtyCodes: ["trauma_ptsd"], licenceNumber: null, termsAcceptedAt: NOW, submittedAt: NOW });
    await expect(t.db.insert(reviewDecisions).values(decision(id, admin, { versionNo: 2 }))).resolves.toBeDefined();
  });

  it("cannot be updated", async () => {
    const admin = await addProfile("admin");
    const id = await addApplication(await addProfile());
    const [row] = await t.db.insert(reviewDecisions).values(decision(id, admin)).returning();
    expect(await failure(t.pg.query("UPDATE review_decisions SET reason = 'Changed my mind later.' WHERE id = $1", [row.id]))).toMatch(/never edited/);
  });

  it("refuses approval without the identity check, but not without the licence check", async () => {
    const admin = await addProfile("admin");
    const a = await addApplication(await addProfile());
    expect(await failure(t.db.insert(reviewDecisions).values(decision(a, admin, { decision: "approve", reason: null, identityCheck: false })))).toMatch(/review_decisions_identity_check/);
    await expect(t.db.insert(reviewDecisions).values(decision(a, admin, { decision: "approve", reason: null, identityCheck: true, licenceCheck: false }))).resolves.toBeDefined();
  });

  it("refuses a reason outside 10 to 500 characters on needs_info and reject, and any reason on approve", async () => {
    const admin = await addProfile("admin");
    const id = await addApplication(await addProfile());
    for (const reason of [null, "", "too short", "x".repeat(501)]) {
      expect(await failure(t.db.insert(reviewDecisions).values(decision(id, admin, { decision: "reject", reason })))).toMatch(/review_decisions_reason_check/);
    }
    expect(await failure(t.db.insert(reviewDecisions).values(decision(id, admin, { decision: "approve", reason: "A reason on approval." })))).toMatch(/review_decisions_reason_check/);
    await expect(t.db.insert(reviewDecisions).values(decision(id, admin, { decision: "reject", reason: "x".repeat(500) }))).resolves.toBeDefined();
  });

  it("keeps an admin account that has decisions (restrict)", async () => {
    const admin = await addProfile("admin");
    const id = await addApplication(await addProfile());
    await t.db.insert(reviewDecisions).values(decision(id, admin));
    expect(await failure(t.pg.query("DELETE FROM profiles WHERE id = $1", [admin]))).toMatch(/review_decisions_decided_by_profiles_id_fk|violates foreign key/);
  });
});

describe("notification records", () => {
  it("allow one email per event, application and version", async () => {
    const id = await addApplication(await addProfile());
    const row = { event: "application_ready" as const, applicationId: id, versionNo: 1, language: "ar" };
    await t.db.insert(notificationRecords).values(row);
    expect(await failure(t.db.insert(notificationRecords).values(row))).toMatch(/notification_records_event_key/);
    await expect(t.db.insert(notificationRecords).values({ ...row, event: "application_approved" })).resolves.toBeDefined();
  });
});

describe("queueing stored files for removal", () => {
  it("queues the path when a document row is deleted", async () => {
    const id = await addApplication(await addProfile());
    const doc = await addDocument(id);
    await t.pg.query("DELETE FROM application_documents WHERE id = $1", [doc]);
    const paths = (await t.db.select().from(storageDeletions)).map((r) => r.storagePath);
    expect(paths).toContain(`applications/${id}/${doc}`);
  });

  it("queues every path when the account is deleted (the 7-day purge cascade)", async () => {
    const account = await addProfile();
    const id = await addApplication(account);
    const docs = [await addDocument(id, { kind: "identity" }), await addDocument(id), await addDocument(id)];
    await t.pg.query("DELETE FROM auth.users WHERE id = $1", [account]);
    expect((await t.pg.query("SELECT 1 FROM professional_applications WHERE id = $1", [id])).rows).toHaveLength(0);
    const paths = (await t.db.select().from(storageDeletions)).map((r) => r.storagePath);
    for (const doc of docs) expect(paths).toContain(`applications/${id}/${doc}`);
  });
});

describe("row security", () => {
  it("is on, with no policies, for all eight new tables", async () => {
    const names = ["professional_applications", "application_versions", "application_documents", "review_decisions", "professional_accounts", "pending_uploads", "notification_records", "storage_deletions"];
    const rows = (await t.pg.query<{ relname: string; relrowsecurity: boolean }>(`SELECT relname, relrowsecurity FROM pg_class WHERE relname = ANY($1) AND relkind = 'r'`, [names])).rows;
    expect(rows.map((r) => r.relname).sort()).toEqual([...names].sort());
    expect(rows.every((r) => r.relrowsecurity)).toBe(true);
    expect((await t.pg.query("SELECT 1 FROM pg_policies WHERE tablename = ANY($1)", [names])).rows).toHaveLength(0);
  });
});
