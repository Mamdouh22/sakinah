"use server";

import { applyCore, type ApplyResult } from "./apply";
import { applyDeps } from "./deps";

/**
 * Server actions of the onboarding slice (contracts/application-actions.md). The browser calls these; it never calls
 * Supabase. Inputs arrive as plain objects of unknown shape and are read field by field inside the cores: a role, a
 * status or a storage path sent by the browser is never read. Results carry codes and field names only, never the
 * typed values (FR-012). Stages 4 and 5 add the update, re-apply and review actions here.
 */

/** The public application form. Files are not sent here: the form sends upload ids, and the files went to `/api/uploads`. */
export async function submitApplication(input: Record<string, unknown>): Promise<ApplyResult> {
  return applyCore(await applyDeps(), input ?? {});
}
