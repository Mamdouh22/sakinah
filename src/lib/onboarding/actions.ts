"use server";

import { applyCore, type ApplyResult } from "./apply";
import { applyDeps, reapplyDeps, resubmitDeps } from "./deps";
import { reapplyCore, type ReapplyResult } from "./reapply";
import { resubmitCore, type ResubmitResult } from "./resubmit";

/**
 * Server actions of the onboarding slice (contracts/application-actions.md). The browser calls these; it never calls
 * Supabase. Inputs arrive as plain objects of unknown shape and are read field by field inside the cores: a role, a
 * status or a storage path sent by the browser is never read. Results carry codes and field names only, never the
 * typed values (FR-012). Stage 5 adds the review actions here.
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
