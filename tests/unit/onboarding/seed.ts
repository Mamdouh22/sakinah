import { applicationDocuments, applicationVersions, professionalApplications, profiles, reviewDecisions } from "@/lib/db/schema";
import { documentPath, InMemoryDocumentStorage } from "@/lib/onboarding/storage";
import type { TestDb } from "../db/harness";

/** Rows written straight into the test database, the way the admin screens will later (Stage 5), so Stage 4 can be tested alone. */
export const T0 = new Date("2026-12-13T10:00:00Z");

export type SeedStatus = "awaiting_email" | "under_review" | "needs_info" | "rejected" | "approved";

export async function seedApplicant(
  t: TestDb,
  options: { role?: "applicant" | "rejected" | "client" | "professional" | "admin"; email?: string; status?: SeedStatus | null; storage?: InMemoryDocumentStorage; certificates?: number } = {},
) {
  const email = options.email ?? `p${Math.random().toString(36).slice(2, 8)}@example.test`;
  const accountId = await t.createAuthUser(email);
  const role = options.role ?? "applicant";
  await t.db.insert(profiles).values({
    id: accountId,
    fullName: "Mona Ali",
    email,
    mobile: `+2010${Math.floor(10_000_000 + Math.random() * 89_999_999)}`,
    role,
    preferredLanguage: "ar",
    termsAcceptedAt: T0,
  });
  const status = options.status === undefined ? "under_review" : options.status;
  if (status === null) return { accountId, email, applicationId: null as string | null, documentIds: { identity: "", certificates: [] as string[] } };

  const applicationId = crypto.randomUUID();
  await t.db.insert(professionalApplications).values({
    id: applicationId,
    accountId,
    professionalType: "therapist",
    status,
    currentVersion: 1,
    reviewableAt: status === "awaiting_email" ? null : T0,
    createdAt: T0,
  });
  await t.db.insert(applicationVersions).values({
    applicationId,
    versionNo: 1,
    fullName: "Mona Ali",
    yearsOfExperience: 7,
    specialtyCodes: ["individual_therapy", "trauma_ptsd"],
    licenceNumber: "PSY-12345",
    termsAcceptedAt: T0,
    submittedAt: T0,
  });
  const identity = crypto.randomUUID();
  const certificates = Array.from({ length: options.certificates ?? 1 }, () => crypto.randomUUID());
  const rows = [
    { id: identity, kind: "identity" as const },
    ...certificates.map((id) => ({ id, kind: "certificate" as const })),
  ];
  await t.db.insert(applicationDocuments).values(
    rows.map((r) => ({ id: r.id, applicationId, kind: r.kind, storagePath: documentPath(applicationId, r.id), contentType: "image/jpeg", sizeBytes: 300, addedInVersion: 1 })),
  );
  for (const r of rows) await options.storage?.put(documentPath(applicationId, r.id), Uint8Array.from([0xff, 0xd8, 0xff, 1]), "image/jpeg");
  return { accountId, email, applicationId, documentIds: { identity, certificates } };
}

/** The admin's decision on version `versionNo`, written directly. Returns the admin's id. */
export async function seedDecision(t: TestDb, applicationId: string, decision: "needs_info" | "reject" | "approve", reason: string | null, versionNo = 1) {
  const adminId = await t.createAuthUser(`admin${Math.random().toString(36).slice(2, 8)}@example.test`);
  await t.db.insert(profiles).values({ id: adminId, fullName: "Admin", email: `a${adminId}@example.test`, mobile: `+2011${Math.floor(10_000_000 + Math.random() * 89_999_999)}`, role: "admin", preferredLanguage: "en", termsAcceptedAt: T0 });
  await t.db.insert(reviewDecisions).values({ applicationId, versionNo, decision, reason, identityCheck: true, licenceCheck: null, decidedBy: adminId, decidedAt: new Date(T0.getTime() + 3_600_000) });
  return adminId;
}

/** An admin account (profile row only), the way `create-admin` makes one. Returns its id. */
export async function seedAdmin(t: TestDb) {
  const adminId = await t.createAuthUser(`admin${Math.random().toString(36).slice(2, 8)}@example.test`);
  await t.db.insert(profiles).values({ id: adminId, fullName: "Review Admin", email: `a${adminId}@example.test`, mobile: `+2012${Math.floor(10_000_000 + Math.random() * 89_999_999)}`, role: "admin", preferredLanguage: "en", termsAcceptedAt: T0 });
  return adminId;
}

/** Empties what these tests create. Approvals go first (they point at a decision), then decisions (they keep their admin's profile in place). */
export async function resetOnboarding(t: TestDb) {
  await t.pg.exec("DELETE FROM professional_accounts");
  await t.pg.exec("DELETE FROM review_decisions");
  await t.pg.exec("DELETE FROM auth.users");
  await t.pg.exec("DELETE FROM pending_uploads");
  await t.pg.exec("DELETE FROM storage_deletions");
  await t.pg.exec("DELETE FROM rate_limits");
}
