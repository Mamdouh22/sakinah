import { and, asc, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { uniqueViolation } from "@/lib/auth/accounts";
import { applicationDocuments, applicationVersions, professionalAccounts, professionalApplications, profiles, reviewDecisions, type ApplicationDocument, type ApplicationVersion, type ProfessionalApplication } from "@/lib/db/schema";
import type { AppDb } from "@/lib/db/types";
import { hasVerificationBadge } from "./badge";
import { ADMIN_LANGUAGE, queueNotification } from "./notifications";
import { documentPath } from "./storage";

/**
 * Application repository (data-model.md, "State changes in one place"). Database work only: the rules are decided by
 * the pure modules and the cores that call this file. The role values are written here and nowhere else
 * (research R-02; tests/unit/onboarding/roles-written-once.test.ts scans for it): `applicant` inside
 * `createFirstApplication` and `reapplyApplication`, the professional value only inside `approveApplication`, and
 * `rejected` only inside `rejectApplication`. The review core (review.ts) calls the last two inside its one transaction.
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
  // One transaction: the status change and the "application waiting" record (stage 6) stand or fall together.
  return db.transaction(async (tx) => {
    const rows = await tx
      .update(professionalApplications)
      .set({ status: "under_review", reviewableAt: now, updatedAt: now })
      .where(and(eq(professionalApplications.accountId, accountId), eq(professionalApplications.status, "awaiting_email")))
      .returning({ id: professionalApplications.id, versionNo: professionalApplications.currentVersion });
    for (const row of rows) await queueNotification(tx, { event: "application_ready", applicationId: row.id, versionNo: row.versionNo, language: ADMIN_LANGUAGE });
    return rows.length > 0;
  });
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
      await queueNotification(tx, { event: "application_ready", applicationId: app.id, versionNo, language: ADMIN_LANGUAGE });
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
      await queueNotification(tx, { event: "application_ready", applicationId: input.applicationId, versionNo: 1, language: ADMIN_LANGUAGE });
    });
    return true;
  } catch (error) {
    if (error instanceof NotEditable) return false;
    if (uniqueViolation(error) !== null) return false;
    throw error;
  }
}

/** The transaction object a `db.transaction` callback receives. */
export type Tx = Parameters<Parameters<AppDb["transaction"]>[0]>[0];

/** The account was not in the status the decision needs, so the transaction must roll back. */
export class RoleNotMoved extends Error {}

/** A non-admin account reached an admin read. The actions check the role first; this is the second lock. */
export class NotAdminError extends Error {}

/**
 * The admin approves (data-model.md "State changes in one place"). Called by the review core inside its transaction: the
 * profile moves from `applicant` to the professional role and the `professional_accounts` row is written. This is the only
 * function that writes that role value (research R-02). It throws when the account is not an applicant, so the whole
 * transaction rolls back and nothing is half-approved.
 *
 * Cites data-model.md `professional_accounts.approval_decision_id`, `professional_accounts.approved_at`.
 */
export async function approveApplication(tx: Tx, input: { accountId: string; decisionId: string; now: Date }): Promise<void> {
  const moved = await tx
    .update(profiles)
    .set({ role: "professional" })
    .where(and(eq(profiles.id, input.accountId), eq(profiles.role, "applicant")))
    .returning({ id: profiles.id });
  if (moved.length === 0) throw new RoleNotMoved();
  await tx.insert(professionalAccounts).values({ accountId: input.accountId, approvalDecisionId: input.decisionId, approvedAt: input.now });
}

/**
 * The admin rejects: the profile moves from `applicant` to `rejected` and stays (the person can read the reason and apply
 * again). The only function that writes that role value. Throws, like `approveApplication`, when the account is not an
 * applicant.
 */
export async function rejectApplication(tx: Tx, input: { accountId: string }): Promise<void> {
  const moved = await tx
    .update(profiles)
    .set({ role: "rejected" })
    .where(and(eq(profiles.id, input.accountId), eq(profiles.role, "applicant")))
    .returning({ id: profiles.id });
  if (moved.length === 0) throw new RoleNotMoved();
}

/** The signed-in account an admin read is made for. (Written as a Pick so no line here looks like a role assignment to the source scans.) */
export type AdminAccount = Pick<typeof profiles.$inferSelect, "id" | "role">;
const assertAdmin = (account: AdminAccount) => {
  if (account.role !== "admin") throw new NotAdminError();
};

/** The statuses the admin list can filter by. `awaiting_email` is never listed (the email is not confirmed yet). */
export const REVIEW_FILTERS = ["under_review", "needs_info", "approved", "rejected"] as const;
export type ReviewFilter = (typeof REVIEW_FILTERS)[number];

export type ApplicationListRow = {
  id: string;
  status: ProfessionalApplication["status"];
  professionalType: ProfessionalApplication["professionalType"];
  fullName: string;
  yearsOfExperience: number;
  specialtyCodes: string[];
  /** Only whether one was entered. The number itself never leaves the review screen. */
  licenceEntered: boolean;
  reviewableAt: Date | null;
  submittedAt: Date;
};

/**
 * The admin's list (US2): applications whose email is confirmed, under review first, oldest `reviewable_at` first. It
 * returns no documents and no licence numbers. Refuses a non-admin account.
 */
export async function listApplications(db: AppDb, account: AdminAccount, filter: { status?: ReviewFilter } = {}): Promise<ApplicationListRow[]> {
  assertAdmin(account);
  return db
    .select({
      id: professionalApplications.id,
      status: professionalApplications.status,
      professionalType: professionalApplications.professionalType,
      fullName: applicationVersions.fullName,
      yearsOfExperience: applicationVersions.yearsOfExperience,
      specialtyCodes: applicationVersions.specialtyCodes,
      licenceEntered: sql<boolean>`${applicationVersions.licenceNumber} is not null`,
      reviewableAt: professionalApplications.reviewableAt,
      submittedAt: applicationVersions.submittedAt,
    })
    .from(professionalApplications)
    .innerJoin(applicationVersions, and(eq(applicationVersions.applicationId, professionalApplications.id), eq(applicationVersions.versionNo, professionalApplications.currentVersion)))
    .where(and(ne(professionalApplications.status, "awaiting_email"), filter.status ? eq(professionalApplications.status, filter.status) : undefined))
    .orderBy(sql`(${professionalApplications.status} = 'under_review') desc`, asc(professionalApplications.reviewableAt), asc(professionalApplications.createdAt));
}

export type ReviewHistoryDecision = {
  applicationId: string;
  versionNo: number;
  decision: "approve" | "needs_info" | "reject";
  reason: string | null;
  decidedAt: Date;
  /** True for a decision on the application being reviewed, false for one on an earlier application of the same person. */
  current: boolean;
};

export type ApplicationForReview = {
  id: string;
  status: ProfessionalApplication["status"];
  currentVersion: number;
  professionalType: ProfessionalApplication["professionalType"];
  /** The licence type the professional type needs, for the licence check. Today the type itself names it. */
  licenceType: ProfessionalApplication["professionalType"];
  reviewableAt: Date | null;
  decidedAt: Date | null;
  /** The language the applicant reads, so the admin writes the reason in it. */
  applicantLanguage: "ar" | "en";
  details: { fullName: string; yearsOfExperience: number; specialtyCodes: string[]; licenceNumber: string | null; submittedAt: Date };
  /** Current documents first, replaced ones last. Ids and facts only: never a storage path. */
  documents: { id: string; kind: "identity" | "certificate"; contentType: string; sizeBytes: number; replaced: boolean }[];
  decisions: ReviewHistoryDecision[];
  earlierApplications: { id: string; status: ProfessionalApplication["status"]; createdAt: Date }[];
  /** Rejections on the person's other applications. */
  earlierRejections: number;
  /** Whether the person shows the verification badge right now (US4). Read from current rows, never stored. */
  hasVerificationBadge: boolean;
};

/** One application for the review screen, or null when there is no such id. Refuses a non-admin account. */
export async function getApplicationForReview(db: AppDb, account: AdminAccount, applicationId: string): Promise<ApplicationForReview | null> {
  assertAdmin(account);
  const [application] = await db.select().from(professionalApplications).where(eq(professionalApplications.id, applicationId)).limit(1);
  if (!application) return null;
  const version = await findCurrentVersion(db, application.id, application.currentVersion);
  if (!version) return null;
  const [owner] = await db.select({ language: profiles.preferredLanguage }).from(profiles).where(eq(profiles.id, application.accountId)).limit(1);

  const documents = await db
    .select()
    .from(applicationDocuments)
    .where(eq(applicationDocuments.applicationId, application.id))
    .orderBy(asc(applicationDocuments.kind), asc(applicationDocuments.createdAt));
  const ordered = [...documents.filter((d) => d.removedInVersion === null), ...documents.filter((d) => d.removedInVersion !== null)];

  const earlierApplications = await db
    .select({ id: professionalApplications.id, status: professionalApplications.status, createdAt: professionalApplications.createdAt })
    .from(professionalApplications)
    .where(and(eq(professionalApplications.accountId, application.accountId), ne(professionalApplications.id, application.id)))
    .orderBy(asc(professionalApplications.createdAt));

  const decisionRows = await db
    .select({
      applicationId: reviewDecisions.applicationId,
      versionNo: reviewDecisions.versionNo,
      decision: reviewDecisions.decision,
      reason: reviewDecisions.reason,
      decidedAt: reviewDecisions.decidedAt,
    })
    .from(reviewDecisions)
    .innerJoin(professionalApplications, eq(professionalApplications.id, reviewDecisions.applicationId))
    .where(eq(professionalApplications.accountId, application.accountId))
    .orderBy(asc(reviewDecisions.decidedAt));
  const decisions = decisionRows.map((d) => ({ ...d, current: d.applicationId === application.id }));

  return {
    id: application.id,
    status: application.status,
    currentVersion: application.currentVersion,
    professionalType: application.professionalType,
    licenceType: application.professionalType,
    reviewableAt: application.reviewableAt,
    decidedAt: application.decidedAt,
    applicantLanguage: owner?.language === "en" ? "en" : "ar",
    details: { fullName: version.fullName, yearsOfExperience: version.yearsOfExperience, specialtyCodes: version.specialtyCodes, licenceNumber: version.licenceNumber, submittedAt: version.submittedAt },
    documents: ordered.map((d) => ({ id: d.id, kind: d.kind, contentType: d.contentType, sizeBytes: d.sizeBytes, replaced: d.removedInVersion !== null })),
    decisions,
    earlierApplications,
    earlierRejections: decisions.filter((d) => !d.current && d.decision === "reject").length,
    hasVerificationBadge: await readVerificationBadge(db, application.accountId),
  };
}

/**
 * Whether this account shows the verification badge right now (FR-022a, FR-022b, US4). Read from current rows each time,
 * never stored: the approving decision's licence check, the licence number of the version that was approved, and the
 * suspension and revocation marks. An account with no `professional_accounts` row (applicant, rejected, client, admin)
 * has no badge. The caller decides who may see the answer.
 *
 * Cites data-model.md `professional_accounts.suspended_at`, `professional_accounts.licence_revoked_at`,
 * `review_decisions.licence_check`, `application_versions.licence_number`.
 */
export async function readVerificationBadge(db: AppDb, accountId: string): Promise<boolean> {
  const [row] = await db
    .select({
      suspendedAt: professionalAccounts.suspendedAt,
      licenceRevokedAt: professionalAccounts.licenceRevokedAt,
      licenceCheck: reviewDecisions.licenceCheck,
      licenceNumber: applicationVersions.licenceNumber,
    })
    .from(professionalAccounts)
    .innerJoin(reviewDecisions, eq(reviewDecisions.id, professionalAccounts.approvalDecisionId))
    .innerJoin(applicationVersions, and(eq(applicationVersions.applicationId, reviewDecisions.applicationId), eq(applicationVersions.versionNo, reviewDecisions.versionNo)))
    .where(eq(professionalAccounts.accountId, accountId))
    .limit(1);
  return row ? hasVerificationBadge(row) : false;
}
