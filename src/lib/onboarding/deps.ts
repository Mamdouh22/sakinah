import "server-only";
import { authAdmin, queueConfirmation } from "@/lib/auth/deps";
import { now } from "@/lib/auth/clock";
import { getCurrentAccount, requireRole } from "@/lib/auth/guards";
import type { Role } from "@/lib/auth/roles";
import { requestOrigin } from "@/lib/auth/request-origin";
import { adminClient } from "@/lib/auth/supabase";
import { db } from "@/lib/db/client";
import { getEnv } from "@/lib/env";
import type { ApplyDeps } from "./apply";
import { findDocumentForServing } from "./applications-repo";
import type { ReapplyDeps } from "./reapply";
import { scheduleNotifications } from "./schedule";
import type { ResubmitDeps } from "./resubmit";
import type { ServeDeps } from "./serve-document";
import { createSupabaseDocumentStorage } from "./storage";
import type { UploadDeps } from "./uploads";

/**
 * The real dependencies the onboarding cores are given: the database, the Supabase admin client, the private storage
 * and the mailer. This is the only file that joins them, so the cores stay testable with fakes. Server-only.
 */

export async function applyDeps(): Promise<ApplyDeps> {
  return {
    db: db(),
    hmacSecret: getEnv().RATE_LIMIT_HMAC_SECRET,
    now,
    originAddress: await requestOrigin(),
    auth: authAdmin(),
    // Any live session means the caller is already someone: nobody signed in may apply (FR-007).
    signedIn: (await getCurrentAccount()) !== null,
    queueConfirmation,
  };
}

export async function uploadDeps(): Promise<UploadDeps> {
  const account = await getCurrentAccount();
  return {
    db: db(),
    storage: createSupabaseDocumentStorage(adminClient()),
    hmacSecret: getEnv().RATE_LIMIT_HMAC_SECRET,
    now,
    originAddress: await requestOrigin(),
    account: account ? { id: account.id, role: account.role } : null,
  };
}

export async function documentDeps(): Promise<ServeDeps> {
  const account = await getCurrentAccount();
  const database = db();
  return {
    account: account ? { id: account.id, role: account.role } : null,
    findDocument: (documentId) => findDocumentForServing(database, documentId),
    storage: createSupabaseDocumentStorage(adminClient()),
  };
}

export async function resubmitDeps(): Promise<ResubmitDeps> {
  // The account comes from the session on the server, never from the request.
  const account = await getCurrentAccount();
  return { db: db(), now, account: account ? { id: account.id, role: account.role } : null, afterCommit: scheduleNotifications };
}

/**
 * The admin's actions (Stage 5). `requireRole` runs here, inside the action, on every call: a visitor or any other role is
 * sent away before anything is read or written, and the admin id comes from the session.
 */
export async function adminDeps(): Promise<{ db: ReturnType<typeof db>; now: () => Date; admin: { id: string; role: Role } }> {
  const account = await requireRole(["admin"], "/admin/applications");
  return { db: db(), now, admin: { id: account.id, role: account.role } };
}

export async function reapplyDeps(): Promise<ReapplyDeps> {
  const account = await getCurrentAccount();
  return {
    db: db(),
    hmacSecret: getEnv().RATE_LIMIT_HMAC_SECRET,
    now,
    originAddress: await requestOrigin(),
    account: account ? { id: account.id, role: account.role } : null,
    afterCommit: scheduleNotifications,
  };
}
