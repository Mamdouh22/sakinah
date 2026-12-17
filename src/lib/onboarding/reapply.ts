import type { Role } from "@/lib/auth/roles";
import type { FieldCode } from "@/lib/auth/sign-up-codes";
import type { AppDb } from "@/lib/db/types";
import { logError } from "@/lib/log";
import { originKey } from "@/lib/rate-limit/keys";
import { checkBuckets, recordEvent } from "@/lib/rate-limit/store";
import { validate, type ErrorCode } from "@/lib/validation";
import type { ApplyField } from "./apply-codes";
import { findLatestApplication, reapplyApplication } from "./applications-repo";
import { claimPendingUploads, discardClaimed } from "./pending-uploads";
import { notifyAfterCommit } from "./notifications";
import { text, textList } from "./read-input";
import { isUuid } from "./uploads";

/**
 * The reapply core (contracts/application-actions.md `reapplyApplication`, FR-024, FR-025): a rejected person applies
 * again. Application details only; the account's own name and confirmed email are reused. No waiting time and no attempt
 * limit. The one abuse limit (`apply_origin`) counts only requests that pass validation, so a person correcting a bad
 * scan is never paused by it. Only the role `rejected` may use this.
 */
export type ReapplyDeps = {
  db: AppDb;
  hmacSecret: string;
  now: () => Date;
  originAddress: string;
  account: { id: string; role: Role } | null;
  /** Called once after the change has committed, so the email is sent after the response. */
  afterCommit?: () => void;
};

export type ReapplyResult =
  | { ok: true }
  | { ok: false; code: "application.notEditable" }
  | { ok: false; code: "invalid"; fieldErrors: Partial<Record<ApplyField, FieldCode>> }
  | { ok: false; code: "auth.paused"; retryInMinutes: number }
  | { ok: false; code: "auth.genericError" };

const NOT_EDITABLE: ReapplyResult = { ok: false, code: "application.notEditable" };

export async function reapplyCore(deps: ReapplyDeps, input: Record<string, unknown>): Promise<ReapplyResult> {
  const { db, now, account } = deps;

  // Guard: role rejected, and the latest application is a rejected one (so there is no open application).
  if (!account || account.role !== "rejected") return NOT_EDITABLE;
  const latest = await findLatestApplication(db, account.id);
  if (!latest || latest.status !== "rejected") return NOT_EDITABLE;

  // Validate the application details with the shared rules. No role, status, name, email or mobile is read.
  const fieldErrors: Partial<Record<ApplyField, FieldCode>> = {};
  const fail = (field: ApplyField, code: ErrorCode) => {
    fieldErrors[field] ??= code;
  };
  const typeResult = validate("professionalType", text(input.professionalType));
  if (!typeResult.ok) fail("professionalType", typeResult.code);
  const empty = validate("required", text(input.yearsOfExperience));
  const yearsResult = empty.ok ? validate("years", text(input.yearsOfExperience)) : empty;
  if (!yearsResult.ok) fail("yearsOfExperience", yearsResult.code);
  const specialtyResult = validate("specialties", textList(input.specialties).join(","));
  if (!specialtyResult.ok) fail("specialties", specialtyResult.code);
  const licenceResult = validate("licence", text(input.licenceNumber));
  if (!licenceResult.ok) fail("licenceNumber", licenceResult.code);
  const terms = validate("terms", text(input.acceptTerms) || (input.acceptTerms === true ? "true" : ""));
  if (!terms.ok) fail("acceptTerms", terms.code);

  const applicationId = isUuid(input.applicationId) ? input.applicationId.toLowerCase() : null;
  const identityId = isUuid(input.identityUploadId) ? input.identityUploadId.toLowerCase() : null;
  const identityRule = validate("identityDocument", applicationId && identityId ? "1" : "0");
  if (!identityRule.ok) fail("identity", identityRule.code);
  const certificateIds = textList(input.certificateUploadIds).map((id) => id.toLowerCase());
  const certificateRule = validate("certificates", String(certificateIds.length));
  if (!certificateRule.ok) fail("certificates", certificateRule.code);
  else if (!certificateIds.every(isUuid) || new Set(certificateIds).size !== certificateIds.length) fail("certificates", "file.unreadable");

  if (Object.keys(fieldErrors).length > 0 || !typeResult.ok || !yearsResult.ok || !specialtyResult.ok || !licenceResult.ok || !applicationId || !identityId) {
    return { ok: false, code: "invalid", fieldErrors };
  }

  // The abuse limit, after validation: a request with a field mistake is not counted.
  const origin = originKey(deps.hmacSecret, deps.originAddress);
  const decision = await checkBuckets(db, [{ bucket: "apply_origin", keyHash: origin }], now());
  if (!decision.allowed) return { ok: false, code: "auth.paused", retryInMinutes: decision.kind === "paused" ? decision.retryInMinutes : 1 };
  await recordEvent(db, "apply_origin", origin, now());

  const items = [{ id: identityId, kind: "identity" as const }, ...certificateIds.map((id) => ({ id, kind: "certificate" as const }))];
  const claimed = await claimPendingUploads(db, { applicationId, accountId: account.id, items, now: now() });
  if (!claimed) return { ok: false, code: "invalid", fieldErrors: { identity: "file.required" } };
  const claimedIds = claimed.map((c) => c.id);

  try {
    const saved = await reapplyApplication(db, {
      accountId: account.id,
      applicationId,
      professionalType: typeResult.value as "therapist" | "psychiatrist",
      yearsOfExperience: Number(yearsResult.value),
      specialtyCodes: specialtyResult.value.split(","),
      licenceNumber: licenceResult.value === "" ? null : licenceResult.value,
      documents: claimed.map((c) => ({ id: c.id, kind: c.kind, contentType: c.contentType, sizeBytes: c.sizeBytes })),
      now: now(),
    });
    if (!saved) {
      await discardClaimed(db, claimedIds);
      return NOT_EDITABLE;
    }
    notifyAfterCommit(deps.afterCommit);
    return { ok: true };
  } catch (error) {
    logError("reapply_failed", error);
    try {
      await discardClaimed(db, claimedIds);
    } catch (cleanupError) {
      logError("reapply_cleanup_failed", cleanupError);
    }
    return { ok: false, code: "auth.genericError" };
  }
}
