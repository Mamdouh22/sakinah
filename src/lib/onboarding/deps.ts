import "server-only";
import { authAdmin, queueConfirmation } from "@/lib/auth/deps";
import { now } from "@/lib/auth/clock";
import { getCurrentAccount } from "@/lib/auth/guards";
import { requestOrigin } from "@/lib/auth/request-origin";
import { adminClient } from "@/lib/auth/supabase";
import { db } from "@/lib/db/client";
import { getEnv } from "@/lib/env";
import type { ApplyDeps } from "./apply";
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
