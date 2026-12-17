import type { Role } from "@/lib/auth/roles";
import type { FieldCode } from "@/lib/auth/sign-up-codes";
import type { AppDb } from "@/lib/db/types";
import { logError } from "@/lib/log";
import { validate, type ErrorCode } from "@/lib/validation";
import type { ApplyField } from "./apply-codes";
import { findCurrentVersion, findLatestApplication, listCurrentDocuments, resubmitApplication } from "./applications-repo";
import { claimPendingUploads, discardClaimed } from "./pending-uploads";
import { notifyAfterCommit } from "./notifications";
import { text, textList } from "./read-input";
import { isUuid } from "./uploads";

/**
 * The resubmit core (contracts/application-actions.md `resubmitApplication`): the applicant answers "needs more
 * information". Exactly three things can change: the name, the application details (specialties, years, licence number)
 * and the documents (owner decision 2026-12-13). Email and mobile are not editable: this file never reads such a field,
 * and neither a role, a status nor an id of someone else's. The account comes from the session, not from the request.
 */
export type ResubmitDeps = {
  db: AppDb;
  now: () => Date;
  /** The signed-in account, or null for a visitor. */
  account: { id: string; role: Role } | null;
  /** Called once after the change has committed, so the email is sent after the response. */
  afterCommit?: () => void;
};

export type ResubmitResult =
  | { ok: true }
  | { ok: false; code: "application.notEditable" }
  | { ok: false; code: "invalid"; fieldErrors: Partial<Record<ApplyField, FieldCode>> }
  | { ok: false; code: "auth.genericError" };

const NOT_EDITABLE: ResubmitResult = { ok: false, code: "application.notEditable" };
const has = (value: unknown) => value !== undefined && value !== null;

export async function resubmitCore(deps: ResubmitDeps, input: Record<string, unknown>): Promise<ResubmitResult> {
  const { db, now, account } = deps;

  // Guard: role applicant, the latest application waits for information, and it is the one named. Nothing else may change.
  if (!account || account.role !== "applicant") return NOT_EDITABLE;
  const latest = await findLatestApplication(db, account.id);
  const named = isUuid(input.applicationId) ? input.applicationId.toLowerCase() : null;
  if (!latest || latest.status !== "needs_info" || latest.id !== named) return NOT_EDITABLE;
  const previous = await findCurrentVersion(db, latest.id, latest.currentVersion);
  if (!previous) return NOT_EDITABLE;

  // The changed fields are checked with the shared rules; a field that is left out keeps its value.
  const fieldErrors: Partial<Record<ApplyField, FieldCode>> = {};
  const fail = (field: ApplyField, code: ErrorCode) => {
    fieldErrors[field] ??= code;
  };
  const changed = (rule: "name" | "years", field: ApplyField, value: unknown, keep: string): string => {
    if (!has(value)) return keep;
    const empty = validate("required", text(value));
    if (!empty.ok) {
      fail(field, empty.code);
      return keep;
    }
    const result = validate(rule, text(value));
    if (!result.ok) {
      fail(field, result.code);
      return keep;
    }
    return result.value;
  };
  const fullName = changed("name", "fullName", input.fullName, previous.fullName);
  const years = changed("years", "yearsOfExperience", input.yearsOfExperience, String(previous.yearsOfExperience));
  let specialtyCodes = previous.specialtyCodes;
  if (has(input.specialties)) {
    const result = validate("specialties", textList(input.specialties).join(","));
    if (!result.ok) fail("specialties", result.code);
    else specialtyCodes = result.value.split(",");
  }
  let licenceNumber = previous.licenceNumber;
  if (has(input.licenceNumber)) {
    const result = validate("licence", text(input.licenceNumber));
    if (!result.ok) fail("licenceNumber", result.code);
    else licenceNumber = result.value === "" ? null : result.value;
  }

  // The documents: what is current now, what the applicant drops, what they add.
  const current = await listCurrentDocuments(db, latest.id);
  const identityId = isUuid(input.identityUploadId) ? input.identityUploadId.toLowerCase() : null;
  const certificateIds = textList(input.certificateUploadIds).map((id) => id.toLowerCase());
  const removeIds = [...new Set(textList(input.removeDocumentIds).map((id) => id.toLowerCase()))];
  if (!certificateIds.every(isUuid)) fail("certificates", "file.unreadable");
  const currentIds = new Set(current.map((d) => d.id));
  // Only this application's own current documents can be dropped.
  if (!removeIds.every((id) => currentIds.has(id))) fail("certificates", "file.unreadable");
  const currentIdentity = current.find((d) => d.kind === "identity");
  if (currentIdentity && removeIds.includes(currentIdentity.id) && !identityId) fail("identity", "file.required");
  const keptCertificates = current.filter((d) => d.kind === "certificate" && !removeIds.includes(d.id)).length;
  const certificateRule = validate("certificates", String(keptCertificates + certificateIds.length));
  if (!certificateRule.ok) fail("certificates", certificateRule.code);
  else if (new Set(certificateIds).size !== certificateIds.length) fail("certificates", "file.unreadable");

  if (Object.keys(fieldErrors).length > 0) return { ok: false, code: "invalid", fieldErrors };

  // Claim every new file, once, atomically. They must be this account's own uploads for this application.
  const items = [...(identityId ? [{ id: identityId, kind: "identity" as const }] : []), ...certificateIds.map((id) => ({ id, kind: "certificate" as const }))];
  const claimed = await claimPendingUploads(db, { applicationId: latest.id, accountId: account.id, items, now: now() });
  if (!claimed) return { ok: false, code: "invalid", fieldErrors: { [identityId ? "identity" : "certificates"]: "file.required" } };
  const claimedIds = claimed.map((c) => c.id);
  const asDocument = (c: (typeof claimed)[number]) => ({ id: c.id, kind: c.kind, contentType: c.contentType, sizeBytes: c.sizeBytes });

  try {
    const saved = await resubmitApplication(db, {
      accountId: account.id,
      applicationId: latest.id,
      fullName,
      yearsOfExperience: Number(years),
      specialtyCodes,
      licenceNumber,
      newIdentity: claimed.filter((c) => c.kind === "identity").map(asDocument)[0] ?? null,
      newCertificates: claimed.filter((c) => c.kind === "certificate").map(asDocument),
      removeDocumentIds: removeIds,
      now: now(),
    });
    if (!saved) {
      await discardClaimed(db, claimedIds);
      return NOT_EDITABLE;
    }
    notifyAfterCommit(deps.afterCommit);
    return { ok: true };
  } catch (error) {
    // Nothing half-made remains: the transaction rolled back, and the files this request claimed are queued for removal.
    logError("resubmit_failed", error);
    try {
      await discardClaimed(db, claimedIds);
    } catch (cleanupError) {
      logError("resubmit_cleanup_failed", cleanupError);
    }
    return { ok: false, code: "auth.genericError" };
  }
}
