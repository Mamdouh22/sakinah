import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { uniqueViolation } from "@/lib/auth/accounts";
import { applicationDocuments, applicationVersions, professionalApplications, profiles, reviewDecisions, type ApplicationDocument, type ApplicationVersion, type ProfessionalApplication } from "@/lib/db/schema";
import type { AppDb } from "@/lib/db/types";
import { documentPath } from "./storage";

/**
 * Application repository (data-model.md, "State changes in one place"). Database work only: the rules are decided by
 * the pure modules and the cores that call this file. The role values are written here and nowhere else
 * (research R-02; tests/unit/onboarding/roles-written-once.test.ts scans for it): `applicant` only inside
 * `createFirstApplication`. Later stages add the other writers to this file.
 */

export type NewFirstApplication = {
  /** The auth user id, which is also the profile id. */
  accountId: string;
  fullName: string;
  email: string;
  /** Normalised +201XXXXXXXXX. */
  mobile: string;
  preferredLanguage: "ar" | "en";
  /** Minted by the form with its first file. */
  applicationId: string;
  professionalType: "therapist";
  yearsOfExperience: number;
  specialtyCodes: string[];
  /** Upper case, or null when none was entered. */
  licenceNumber: string | null;
  now: Date;
  /** The claimed uploads. Each upload id becomes the document id. */
  documents: { id: string; kind: "identity" | "certificate"; contentType: string; sizeBytes: number }[];
};

export type CreateFirstResult = { ok: true } | { ok: false; clash: "email" | "mobile" | "unknown" };

/**
 * Visitor submits (data-model.md): in ONE transaction, the profile with role `applicant`, the application
 * (`awaiting_email`), version 1, the document rows and the terms time. A unique index decides a race on the email, the
 * mobile number or the application id: the loser gets `clash`, never a half-made account.
 *
 * Cites data-model.md `professional_applications.status`, `application_versions.terms_accepted_at`,
 * `application_documents.added_in_version`.
 */
export async function createFirstApplication(db: AppDb, input: NewFirstApplication): Promise<CreateFirstResult> {
  try {
    await db.transaction(async (tx) => {
      await tx.insert(profiles).values({
        id: input.accountId,
        fullName: input.fullName,
        email: input.email.trim().toLowerCase(),
        mobile: input.mobile,
        role: "applicant",
        preferredLanguage: input.preferredLanguage,
        termsAcceptedAt: input.now,
      });
      await tx.insert(professionalApplications).values({
        id: input.applicationId,
        accountId: input.accountId,
        professionalType: input.professionalType,
        status: "awaiting_email",
        currentVersion: 1,
      });
      await tx.insert(applicationVersions).values({
        applicationId: input.applicationId,
        versionNo: 1,
        fullName: input.fullName,
        yearsOfExperience: input.yearsOfExperience,
        specialtyCodes: input.specialtyCodes,
        licenceNumber: input.licenceNumber,
        termsAcceptedAt: input.now,
        submittedAt: input.now,
      });
      if (input.documents.length > 0) {
        await tx.insert(applicationDocuments).values(
          input.documents.map((document) => ({
            id: document.id,
            applicationId: input.applicationId,
            kind: document.kind,
            storagePath: documentPath(input.applicationId, document.id),
            contentType: document.contentType,
            sizeBytes: document.sizeBytes,
            addedInVersion: 1,
          })),
        );
      }
    });
    return { ok: true };
  } catch (error) {
    const constraint = uniqueViolation(error);
    if (constraint === null) throw error;
    if (constraint.includes("mobile")) return { ok: false, clash: "mobile" };
    if (constraint.includes("email")) return { ok: false, clash: "email" };
    return { ok: false, clash: "unknown" };
  }
}

/**
 * The email was confirmed: `awaiting_email` becomes `under_review` and `reviewable_at` is set (research R-08).
 * One statement, so it is atomic, and idempotent: a second call, an account with no application and an application in
 * any other status are all left alone. Returns whether it changed something.
 *
 * Cites data-model.md `professional_applications.status`, `professional_applications.reviewable_at`.
 */
export async function makeReviewable(db: AppDb, accountId: string, now: Date): Promise<boolean> {
  const rows = await db
    .update(professionalApplications)
    .set({ status: "under_review", reviewableAt: now, updatedAt: now })
    .where(and(eq(professionalApplications.accountId, accountId), eq(professionalApplications.status, "awaiting_email")))
    .returning({ id: professionalApplications.id });
  return rows.length > 0;
}

/** The account's most recent application, or null. */
export async function findLatestApplication(db: AppDb, accountId: string): Promise<ProfessionalApplication | null> {
  const [row] = await db.select().from(professionalApplications).where(eq(professionalApplications.accountId, accountId)).orderBy(desc(professionalApplications.createdAt)).limit(1);
  return row ?? null;
}

export async function applicationExists(db: AppDb, applicationId: string): Promise<boolean> {
  const [row] = await db.select({ id: professionalApplications.id }).from(professionalApplications).where(eq(professionalApplications.id, applicationId)).limit(1);
  return Boolean(row);
}

/** What the document route needs: where the file is, who owns the application, and whether a later version replaced it. */
export async function findDocumentForServing(db: AppDb, documentId: string): Promise<{ storagePath: string; ownerAccountId: string; removedInVersion: number | null } | null> {
  const [row] = await db
    .select({ storagePath: applicationDocuments.storagePath, ownerAccountId: professionalApplications.accountId, removedInVersion: applicationDocuments.removedInVersion })
    .from(applicationDocuments)
    .innerJoin(professionalApplications, eq(professionalApplications.id, applicationDocuments.applicationId))
    .where(eq(applicationDocuments.id, documentId))
    .limit(1);
  return row ?? null;
}

/** The details of an application's current version, or null. */
export async function findCurrentVersion(db: AppDb, applicationId: string, versionNo: number): Promise<ApplicationVersion | null> {
  const [row] = await db.select().from(applicationVersions).where(and(eq(applicationVersions.applicationId, applicationId), eq(applicationVersions.versionNo, versionNo))).limit(1);
  return row ?? null;
}

/** The application's current documents (not replaced), identity first. */
export async function listCurrentDocuments(db: AppDb, applicationId: string): Promise<ApplicationDocument[]> {
  const rows = await db
    .select()
    .from(applicationDocuments)
    .where(and(eq(applicationDocuments.applicationId, applicationId), isNull(applicationDocuments.removedInVersion)))
    .orderBy(asc(applicationDocuments.kind), asc(applicationDocuments.createdAt));
  return rows;
}

/** The admin's text on the application: the latest decision of the wanted kind, or null. Read only. */
export async function findLatestDecisionText(db: AppDb, applicationId: string, decision: "needs_info" | "reject"): Promise<string | null> {
  const [row] = await db
    .select({ reason: reviewDecisions.reason })
    .from(reviewDecisions)
    .where(and(eq(reviewDecisions.applicationId, applicationId), eq(reviewDecisions.decision, decision)))
    .orderBy(desc(reviewDecisions.decidedAt))
    .limit(1);
  return row?.reason ?? null;
}

export async function findProfileEmail(db: AppDb, accountId: string): Promise<string | null> {
  const [row] = await db.select({ email: profiles.email }).from(profiles).where(eq(profiles.id, accountId)).limit(1);
  return row?.email ?? null;
}

class NotEditable extends Error {}

export type ResubmitChange = {
  accountId: string;
  applicationId: string;
  /** The values of the new version: the old ones with the changes laid over them. */
  fullName: string;
  yearsOfExperience: number;
  specialtyCodes: string[];
  licenceNumber: string | null;
  /** Replaces the current identity document when set. */
  newIdentity: ClaimedDocument | null;
  newCertificates: ClaimedDocument[];
  /** Current documents the applicant dropped (certificates only; the identity document is replaced, never dropped). */
  removeDocumentIds: string[];
  now: Date;
};
export type ClaimedDocument = { id: string; kind: "identity" | "certificate"; contentType: string; sizeBytes: number };

/**
 * The applicant answers "needs more information" (data-model.md "State changes in one place"): in ONE transaction, lock
 * the application, add version n+1, mark replaced or dropped documents (their files stay), add the new documents, set
 * `under_review` and `current_version`. The earlier decision stays. Returns false when the application is no longer
 * waiting for information (someone else got there first). The role is not touched.
 *
 * Cites data-model.md `application_versions.specialty_codes`, `application_versions.years_of_experience`,
 * `application_versions.licence_number`, `application_documents.removed_in_version`, `professional_applications.current_version`.
 */
export async function resubmitApplication(db: AppDb, input: ResubmitChange): Promise<boolean> {
  try {
    await db.transaction(async (tx) => {
      const [app] = await tx
        .select()
        .from(professionalApplications)
        .where(and(eq(professionalApplications.id, input.applicationId), eq(professionalApplications.accountId, input.accountId)))
        .for("update");
      if (!app || app.status !== "needs_info") throw new NotEditable();
      const versionNo = app.currentVersion + 1;
      const [previous] = await tx.select().from(applicationVersions).where(and(eq(applicationVersions.applicationId, app.id), eq(applicationVersions.versionNo, app.currentVersion)));
      if (!previous) throw new NotEditable();

      await tx.insert(applicationVersions).values({
        applicationId: app.id,
        versionNo,
        fullName: input.fullName,
        yearsOfExperience: input.yearsOfExperience,
        specialtyCodes: input.specialtyCodes,
        licenceNumber: input.licenceNumber,
        // The terms were accepted once, at the first submission.
        termsAcceptedAt: previous.termsAcceptedAt,
        submittedAt: input.now,
      });

      // Replaced and dropped documents stay (the admin's history); only the mark is set. The old identity goes first:
      // only one identity document may be current.
      const removed = [...input.removeDocumentIds];
      if (input.newIdentity) {
        await tx
          .update(applicationDocuments)
          .set({ removedInVersion: versionNo })
          .where(and(eq(applicationDocuments.applicationId, app.id), eq(applicationDocuments.kind, "identity"), isNull(applicationDocuments.removedInVersion)))
      }
      if (removed.length > 0) {
        await tx
          .update(applicationDocuments)
          .set({ removedInVersion: versionNo })
          .where(and(eq(applicationDocuments.applicationId, app.id), inArray(applicationDocuments.id, removed), isNull(applicationDocuments.removedInVersion)));
      }
      const added = [...(input.newIdentity ? [input.newIdentity] : []), ...input.newCertificates];
      if (added.length > 0) {
        await tx.insert(applicationDocuments).values(
          added.map((d) => ({ id: d.id, applicationId: app.id, kind: d.kind, storagePath: documentPath(app.id, d.id), contentType: d.contentType, sizeBytes: d.sizeBytes, addedInVersion: versionNo })),
        );
      }

      await tx.update(professionalApplications).set({ status: "under_review", currentVersion: versionNo, updatedAt: input.now }).where(eq(professionalApplications.id, app.id));
      // The shell shows the profile's name, so a corrected name is written there too. Email and mobile are never touched.
      await tx.update(profiles).set({ fullName: input.fullName }).where(eq(profiles.id, input.accountId));
    });
    return true;
  } catch (error) {
    if (error instanceof NotEditable) return false;
    throw error;
  }
}

export type ReapplyInput = {
  accountId: string;
  applicationId: string;
  professionalType: "therapist" | "psychiatrist";
  yearsOfExperience: number;
  specialtyCodes: string[];
  licenceNumber: string | null;
  documents: ClaimedDocument[];
  now: Date;
};

/**
 * A rejected person applies again (FR-024): in ONE transaction, a new application reviewable at once (the email is
 * already confirmed), version 1 with the account's own name, the documents, and the role `rejected` becomes `applicant`.
 * Returns false when the account is not (or no longer) a rejected account with no open application. Earlier
 * applications, documents and decisions are not touched. No waiting time and no attempt limit.
 *
 * Cites data-model.md `professional_applications.status`, `professional_applications.reviewable_at`, `application_versions.terms_accepted_at`.
 */
export async function reapplyApplication(db: AppDb, input: ReapplyInput): Promise<boolean> {
  try {
    await db.transaction(async (tx) => {
      const [profile] = await tx.select().from(profiles).where(eq(profiles.id, input.accountId)).for("update");
      if (!profile || profile.role !== "rejected") throw new NotEditable();
      const open = await tx
        .select({ id: professionalApplications.id })
        .from(professionalApplications)
        .where(and(eq(professionalApplications.accountId, input.accountId), inArray(professionalApplications.status, ["awaiting_email", "under_review", "needs_info"])))
        .limit(1);
      if (open.length > 0) throw new NotEditable();

      await tx.insert(professionalApplications).values({
        id: input.applicationId,
        accountId: input.accountId,
        professionalType: input.professionalType,
        status: "under_review",
        currentVersion: 1,
        reviewableAt: input.now,
        createdAt: input.now,
        updatedAt: input.now,
      });
      await tx.insert(applicationVersions).values({
        applicationId: input.applicationId,
        versionNo: 1,
        fullName: profile.fullName,
        yearsOfExperience: input.yearsOfExperience,
        specialtyCodes: input.specialtyCodes,
        licenceNumber: input.licenceNumber,
        termsAcceptedAt: input.now,
        submittedAt: input.now,
      });
      await tx.insert(applicationDocuments).values(
        input.documents.map((d) => ({ id: d.id, applicationId: input.applicationId, kind: d.kind, storagePath: documentPath(input.applicationId, d.id), contentType: d.contentType, sizeBytes: d.sizeBytes, addedInVersion: 1 })),
      );
      await tx.update(profiles).set({ role: "applicant" }).where(and(eq(profiles.id, input.accountId), eq(profiles.role, "rejected")));
    });
    return true;
  } catch (error) {
    if (error instanceof NotEditable) return false;
    if (uniqueViolation(error) !== null) return false;
    throw error;
  }
}
