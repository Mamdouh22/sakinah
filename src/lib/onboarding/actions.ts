"use server";

import { applyCore, type ApplyResult } from "./apply";
import { getApplicationForReview as readApplicationForReview, listApplications as readApplications, REVIEW_FILTERS, type ApplicationForReview, type ApplicationListRow } from "./applications-repo";
import { adminDeps, applyDeps, reapplyDeps, resubmitDeps } from "./deps";
import { reapplyCore, type ReapplyResult } from "./reapply";
import { resubmitCore, type ResubmitResult } from "./resubmit";
import { decideCore, type ReviewResult } from "./review";
import { scheduleNotifications } from "./schedule";
import { isUuid } from "./uploads";

/**
 * Server actions of the onboarding slice (contracts/application-actions.md). The browser calls these; it never calls
 * Supabase. Inputs arrive as plain objects of unknown shape and are read field by field inside the cores: a role, a
 * status or a storage path sent by the browser is never read. Results carry codes and field names only, never the
 * typed values (FR-012). The three review actions at the end call `requireRole(["admin"])` themselves, on every call.
 */

/** The public application form. Files are not sent here: the form sends upload ids, and the files went to `/api/uploads`. */
export async function submitApplication(input: Record<string, unknown>): Promise<ApplyResult> {
  return applyCore(await applyDeps(), input ?? {});
}

/**
 * The applicant answers "needs more information": name, application details and documents only. The account is read from
 * the session; a role, a status, an email or a mobile number in the input is never read.
 */
export async function resubmitApplication(input: Record<string, unknown>): Promise<ResubmitResult> {
  return resubmitCore(await resubmitDeps(), input ?? {});
}

/** A rejected person applies again: application details only, no waiting time and no attempt limit. */
export async function reapplyApplication(input: Record<string, unknown>): Promise<ReapplyResult> {
  return reapplyCore(await reapplyDeps(), input ?? {});
}

/** The admin's list: confirmed applications, under review first. `status` is one of the four filters or left out. No documents, no licence numbers. */
export async function listApplications(input: { status?: unknown } = {}): Promise<ApplicationListRow[]> {
  const { db, admin } = await adminDeps();
  const status = REVIEW_FILTERS.find((s) => s === input?.status);
  return readApplications(db, admin, status ? { status } : {});
}

/** One application for the review screen, or null. Documents are opened only through `GET /api/documents/[id]`. */
export async function getApplicationForReview(applicationId: unknown): Promise<ApplicationForReview | null> {
  const { db, admin } = await adminDeps();
  if (!isUuid(applicationId)) return null;
  return readApplicationForReview(db, admin, applicationId.toLowerCase());
}

/** The admin decides. The deciding admin is the signed-in one; the input names the application, version and decision only. */
export async function decideApplication(input: Record<string, unknown>): Promise<ReviewResult> {
  const { db, now, admin } = await adminDeps();
  return decideCore({ db, now, adminId: admin.id, afterCommit: scheduleNotifications }, input ?? {});
}
