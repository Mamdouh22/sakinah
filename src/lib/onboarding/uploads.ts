import type { AppDb } from "@/lib/db/types";
import type { Role } from "@/lib/auth/roles";
import { originKey } from "@/lib/rate-limit/keys";
import { checkBuckets, recordEvent } from "@/lib/rate-limit/store";
import { CERTIFICATES_MAX, validateFile, type ErrorCode } from "@/lib/validation";
import { logError } from "@/lib/log";
import { applicationExists, findLatestApplication } from "./applications-repo";
import { checkFile } from "./file-check";
import { countPendingUploads, recordPendingUpload } from "./pending-uploads";
import { documentPath, type DocumentStorage } from "./storage";

/**
 * The upload core behind `POST /api/uploads` (contracts/application-actions.md "Upload one file"). One file per request.
 * Order: limits, kind and application id, who may upload, how many files this submission already has, the real content
 * of the file, storage, the pending row. A bad file is never stored. The answer carries ids only: no path, no address and
 * no file name (the name is never read).
 */

export type UploadAccount = { id: string; role: Role } | null;

export type UploadDeps = {
  db: AppDb;
  storage: DocumentStorage;
  hmacSecret: string;
  now: () => Date;
  originAddress: string;
  /** The signed-in account, or null for a visitor. */
  account: UploadAccount;
};

export type UploadCode = ErrorCode | "apply.uploadNotAllowed" | "apply.uploadInvalid" | "auth.paused" | "auth.genericError";

export type UploadResult =
  | { ok: true; applicationId: string; uploadId: string; contentType: string; sizeBytes: number }
  | { ok: false; code: UploadCode; retryInMinutes?: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

const refuse = (code: UploadCode, retryInMinutes?: number): UploadResult => (retryInMinutes === undefined ? { ok: false, code } : { ok: false, code, retryInMinutes });

export async function uploadCore(deps: UploadDeps, input: { bytes: Uint8Array; kind?: unknown; applicationId?: unknown }): Promise<UploadResult> {
  const { db, now } = deps;

  // 1. Limits come first. Every request counts, so a person cannot probe the checks without limit.
  const origin = originKey(deps.hmacSecret, deps.originAddress);
  const decision = await checkBuckets(db, [{ bucket: "upload_origin", keyHash: origin }], now());
  if (!decision.allowed) return refuse("auth.paused", decision.kind === "paused" ? decision.retryInMinutes : 1);
  await recordEvent(db, "upload_origin", origin, now());

  // 2. The two things the form chooses: the kind and the application id (minted by the form, or ours when none is sent).
  if (input.kind !== "identity" && input.kind !== "certificate") return refuse("apply.uploadInvalid");
  const kind = input.kind;
  if (input.applicationId !== undefined && input.applicationId !== null && input.applicationId !== "" && !isUuid(input.applicationId)) return refuse("apply.uploadInvalid");
  const sent = isUuid(input.applicationId) ? input.applicationId.toLowerCase() : null;

  // 3. Who may upload. A visitor and a rejected account start a new application; an applicant may only add to the one
  //    that is waiting for more information. Anyone else is refused.
  const applicationId = await resolveApplicationId(deps, sent);
  if (!applicationId) return refuse("apply.uploadNotAllowed");

  // 4. This submission's files so far: one identity document and up to five certificates.
  const already = await countPendingUploads(db, { applicationId, kind, now: now() });
  if (kind === "identity" && already >= 1) return refuse("file.identityTooMany");
  if (kind === "certificate" && already >= CERTIFICATES_MAX) return refuse("certificates.tooMany");

  // 5. The file itself, by its real content. The name and the type the browser claims are never looked at.
  const checked = checkFile(input.bytes);
  if (!checked.ok) return refuse(checked.code);
  const verdict = validateFile({ sizeBytes: checked.sizeBytes, contentType: checked.contentType });
  if (!verdict.ok) return refuse(verdict.code);

  // 6. Store, then record. If recording fails the stored file is removed again, so nothing is left behind.
  const uploadId = crypto.randomUUID();
  const path = documentPath(applicationId, uploadId);
  const stored = await deps.storage.put(path, input.bytes, checked.contentType);
  if (!stored.ok) return refuse("auth.genericError");
  try {
    await recordPendingUpload(db, { id: uploadId, applicationId, accountId: deps.account?.id ?? null, kind, contentType: checked.contentType, sizeBytes: checked.sizeBytes, now: now() });
  } catch (error) {
    logError("upload_record_failed", error);
    await deps.storage.delete(path);
    return refuse("auth.genericError");
  }
  return { ok: true, applicationId, uploadId, contentType: checked.contentType, sizeBytes: checked.sizeBytes };
}

/** The application id this upload belongs to, or null when this caller may not upload. */
async function resolveApplicationId(deps: UploadDeps, sent: string | null): Promise<string | null> {
  const { db, account } = deps;
  const startsNew = async () => {
    const id = sent ?? crypto.randomUUID();
    // An id that already names an application is not a new submission: nobody may add files to it this way.
    return (await applicationExists(db, id)) ? null : id;
  };
  if (!account) return startsNew();
  if (account.role === "rejected") return startsNew();
  if (account.role === "applicant") {
    const latest = await findLatestApplication(db, account.id);
    if (!latest || latest.status !== "needs_info") return null;
    return sent === null || sent === latest.id ? latest.id : null;
  }
  return null;
}
