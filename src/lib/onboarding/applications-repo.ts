import { and, desc, eq } from "drizzle-orm";
import { uniqueViolation } from "@/lib/auth/accounts";
import { applicationDocuments, applicationVersions, professionalApplications, profiles, type ProfessionalApplication } from "@/lib/db/schema";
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
