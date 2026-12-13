import type { ApplicationDocument } from "@/lib/db/schema";
import type { AppDb } from "@/lib/db/types";
import type { Role } from "@/lib/auth/roles";
import { findCurrentVersion, findLatestApplication, findLatestDecisionText, findProfileEmail, listCurrentDocuments, makeReviewable } from "./applications-repo";

/**
 * What the /application page shows (US3, gap G43). One panel, chosen from the account's latest application. It never
 * fails and is never blank: an account with no application row gets the neutral under-review text. An application that
 * is still `awaiting_email` is made reviewable here (research R-08, the self-heal for a confirmation that did not finish).
 */
export type Panel = "under_review" | "needs_info" | "rejected";

export type ApplicationView = {
  panel: Panel;
  applicationId: string | null;
  professionalType: "therapist" | "psychiatrist" | null;
  /** The day the team got the application: the later of the email being confirmed and the latest submission. */
  receivedAt: Date | null;
  /** The address the answer is sent to. */
  email: string | null;
  /** The admin's message (needs more information) or reason (rejected), exactly as written. Null when there is none. */
  message: string | null;
  /** The current documents only. */
  documents: Pick<ApplicationDocument, "id" | "kind" | "contentType" | "sizeBytes">[];
  /** The details of the current version, for the update form. */
  details: { fullName: string; yearsOfExperience: number; specialtyCodes: string[]; licenceNumber: string | null } | null;
  /** True when this visit made an `awaiting_email` application reviewable. */
  healed: boolean;
};

const NEUTRAL: ApplicationView = { panel: "under_review", applicationId: null, professionalType: null, receivedAt: null, email: null, message: null, documents: [], details: null, healed: false };

export async function loadApplicationView(db: AppDb, account: { id: string; role: Role }, now: Date): Promise<ApplicationView> {
  const email = await findProfileEmail(db, account.id);
  let application = await findLatestApplication(db, account.id);
  if (!application) return { ...NEUTRAL, email };

  let healed = false;
  if (application.status === "awaiting_email") {
    healed = await makeReviewable(db, account.id, now);
    application = (await findLatestApplication(db, account.id)) ?? application;
  }

  const panel: Panel = application.status === "needs_info" ? "needs_info" : application.status === "rejected" ? "rejected" : "under_review";
  const version = await findCurrentVersion(db, application.id, application.currentVersion);
  const documents = (await listCurrentDocuments(db, application.id)).map((d) => ({ id: d.id, kind: d.kind, contentType: d.contentType, sizeBytes: d.sizeBytes }));
  const message = panel === "needs_info" ? await findLatestDecisionText(db, application.id, "needs_info") : panel === "rejected" ? await findLatestDecisionText(db, application.id, "reject") : null;
  const stamps = [application.reviewableAt, version?.submittedAt].filter((d): d is Date => d instanceof Date);
  const receivedAt = stamps.length > 0 ? new Date(Math.max(...stamps.map((d) => d.getTime()))) : application.createdAt;

  return {
    panel,
    applicationId: application.id,
    professionalType: application.professionalType,
    receivedAt,
    email,
    message,
    documents,
    details: version ? { fullName: version.fullName, yearsOfExperience: version.yearsOfExperience, specialtyCodes: version.specialtyCodes, licenceNumber: version.licenceNumber } : null,
    healed,
  };
}
