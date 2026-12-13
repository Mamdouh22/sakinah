import { isLocale, type Locale } from "@/i18n/routing";
import { findProfileByEmail, findProfileByMobile } from "@/lib/auth/accounts";
import type { AuthAdmin } from "@/lib/auth/sign-up";
import type { FieldCode } from "@/lib/auth/sign-up-codes";
import { issueToken } from "@/lib/auth/tokens";
import type { AppDb } from "@/lib/db/types";
import { logError } from "@/lib/log";
import { identifierKey, originKey } from "@/lib/rate-limit/keys";
import { checkBuckets, recordEvent } from "@/lib/rate-limit/store";
import { passwordConfirm, validate, type ErrorCode } from "@/lib/validation";
import type { ApplyField } from "./apply-codes";
import { createFirstApplication } from "./applications-repo";
import { claimPendingUploads, discardClaimed, releaseClaims } from "./pending-uploads";
import { isUuid } from "./uploads";

export type { ApplyField } from "./apply-codes";

/**
 * The apply core (contracts/application-actions.md `submitApplication`). Everything it needs from outside is passed in,
 * so the unit tests use a fake auth service and a fake mailer. Order: validate, limits, clashes, claim
 * the uploaded files, auth user, profile and application in one transaction, confirmation token, email.
 *
 * The input is read field by field. Nothing else is looked at, so a submitted `role`, `status` or anything extra is
 * ignored (FR-004). The account is always created as an applicant and the application as `awaiting_email`.
 */

export type ApplyResult =
  | { ok: true; email: string }
  | { ok: false; code: "invalid" | "taken"; fieldErrors: Partial<Record<ApplyField, FieldCode>> }
  | { ok: false; code: "auth.paused"; retryInMinutes: number }
  | { ok: false; code: "auth.genericError" }
  | { ok: false; code: "apply.alreadySignedIn" };

export type ApplyDeps = {
  db: AppDb;
  hmacSecret: string;
  now: () => Date;
  originAddress: string;
  auth: AuthAdmin;
  /** True when the request carries a signed-in session of any account: nobody signed in may apply (FR-007). */
  signedIn: boolean;
  queueConfirmation(message: { to: string; token: string; locale: Locale }): void;
};

const text = (value: unknown): string => (typeof value === "string" ? value : "");

function textList(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === "string");
  return typeof value === "string" && value !== "" ? value.split(",") : [];
}

export async function applyCore(deps: ApplyDeps, input: Record<string, unknown>): Promise<ApplyResult> {
  const { db, hmacSecret, now } = deps;
  // A signed-in caller is not offered this form; if a request arrives anyway nothing is created.
  if (deps.signedIn) return { ok: false, code: "apply.alreadySignedIn" };
  const locale: Locale = isLocale(input.locale) ? input.locale : "ar";

  // 1. Validate every field with the shared module. Input that fails is not counted against any limit.
  const fieldErrors: Partial<Record<ApplyField, FieldCode>> = {};
  const fail = (field: ApplyField, code: ErrorCode) => {
    fieldErrors[field] ??= code;
  };
  const checked = (rule: "name" | "email" | "mobile" | "password" | "years" | "professionalType", field: ApplyField, value: string) => {
    const empty = validate("required", value);
    if (!empty.ok) return void fail(field, empty.code);
    const result = validate(rule, value);
    if (!result.ok) return void fail(field, result.code);
    return result.value;
  };

  const fullName = checked("name", "fullName", text(input.fullName));
  const email = checked("email", "email", text(input.email))?.toLowerCase();
  const mobile = checked("mobile", "mobile", text(input.mobile));
  const password = checked("password", "password", text(input.password));
  const confirmText = text(input.passwordConfirm);
  const confirmEmpty = validate("required", confirmText);
  if (!confirmEmpty.ok) fail("passwordConfirm", confirmEmpty.code);
  else {
    const match = passwordConfirm(text(input.password), confirmText);
    if (!match.ok) fail("passwordConfirm", match.code);
  }
  const professionalType = checked("professionalType", "professionalType", text(input.professionalType));
  const years = checked("years", "yearsOfExperience", text(input.yearsOfExperience));
  const specialtyResult = validate("specialties", textList(input.specialties).join(","));
  if (!specialtyResult.ok) fail("specialties", specialtyResult.code);
  const licenceResult = validate("licence", text(input.licenceNumber));
  if (!licenceResult.ok) fail("licenceNumber", licenceResult.code);
  const terms = validate("terms", text(input.acceptTerms) || (input.acceptTerms === true ? "true" : ""));
  if (!terms.ok) fail("acceptTerms", terms.code);

  // The files: the form refers to uploads by id, never by bytes. One identity document, up to five certificates.
  const applicationId = isUuid(input.applicationId) ? input.applicationId.toLowerCase() : null;
  const identityId = isUuid(input.identityUploadId) ? input.identityUploadId.toLowerCase() : null;
  const identityRule = validate("identityDocument", applicationId && identityId ? "1" : "0");
  if (!identityRule.ok) fail("identity", identityRule.code);
  const certificateIds = textList(input.certificateUploadIds).map((id) => id.toLowerCase());
  const certificateRule = validate("certificates", String(certificateIds.length));
  if (!certificateRule.ok) fail("certificates", certificateRule.code);
  else if (!certificateIds.every(isUuid)) fail("certificates", "file.unreadable");

  if (
    Object.keys(fieldErrors).length > 0 ||
    !fullName ||
    !email ||
    !mobile ||
    !password ||
    !professionalType ||
    !years ||
    !specialtyResult.ok ||
    !licenceResult.ok ||
    !applicationId ||
    !identityId
  ) {
    return { ok: false, code: "invalid", fieldErrors };
  }

  // 2. Limits come first. Nothing is looked up or created while the origin is paused.
  const origin = originKey(hmacSecret, deps.originAddress);
  const decision = await checkBuckets(
    db,
    [
      { bucket: "apply_origin", keyHash: origin },
      { bucket: "apply_clash_origin", keyHash: origin },
    ],
    now(),
  );
  if (!decision.allowed) {
    return { ok: false, code: "auth.paused", retryInMinutes: decision.kind === "paused" ? decision.retryInMinutes : 1 };
  }
  await recordEvent(db, "apply_origin", origin, now());

  // 3. Clashes on the lowercase email and the normalised mobile number, exactly as sign-up (all four cases).
  const [byEmail, byMobile] = await Promise.all([findProfileByEmail(db, email), findProfileByMobile(db, mobile)]);
  if (byEmail || byMobile) {
    return taken(deps, origin, { ...(byEmail ? { email: "auth.emailTaken" as const } : {}), ...(byMobile ? { mobile: "auth.mobileTaken" as const } : {}) });
  }

  // 4. Claim every uploaded file, once, atomically. If any cannot be claimed the form asks for that file again.
  const items = [{ id: identityId, kind: "identity" as const }, ...certificateIds.map((id) => ({ id, kind: "certificate" as const }))];
  const claimed = await claimPendingUploads(db, { applicationId, accountId: null, items, now: now() });
  if (!claimed) return { ok: false, code: "invalid", fieldErrors: { identity: "file.required" } };
  const claimedIds = claimed.map((c) => c.id);

  // 5 and 6. The auth user (email not confirmed), then the profile, application, version 1 and documents in one transaction.
  let userId: string | null = null;
  let committed = false;
  try {
    const created = await deps.auth.createUser(email, password);
    if (!created.ok) {
      // Nothing was made: the person can correct the form and send again without choosing the files again.
      await releaseClaims(db, claimedIds);
      if (created.reason === "exists") return taken(deps, origin, { email: "auth.emailTaken" });
      return { ok: false, code: "auth.genericError" };
    }
    userId = created.id;

    const saved = await createFirstApplication(db, {
      accountId: userId,
      fullName,
      email,
      mobile,
      preferredLanguage: locale,
      applicationId,
      professionalType: "therapist",
      yearsOfExperience: Number(years),
      specialtyCodes: specialtyResult.value.split(","),
      licenceNumber: licenceResult.value === "" ? null : licenceResult.value,
      now: now(),
      documents: claimed.map((c) => ({ id: c.id, kind: c.kind, contentType: c.contentType, sizeBytes: c.sizeBytes })),
    });
    if (!saved.ok) {
      await deps.auth.deleteUser(userId);
      if (saved.clash === "mobile" || saved.clash === "email") {
        await releaseClaims(db, claimedIds);
        return taken(deps, origin, saved.clash === "mobile" ? { mobile: "auth.mobileTaken" } : { email: "auth.emailTaken" });
      }
      await discardClaimed(db, claimedIds);
      return { ok: false, code: "auth.genericError" };
    }
    committed = true;

    // 7. The confirmation token and the email (after the response). The send also starts the one-per-minute resend gap.
    const token = await issueToken(db, userId, "confirm_email", now());
    await recordEvent(db, "confirm_target", identifierKey(hmacSecret, email), now());
    deps.queueConfirmation({ to: email, token, locale });
    return { ok: true, email };
  } catch (error) {
    // Nothing half-made remains (FR-001, scenario 12). Deleting the auth user removes the profile, the application and the
    // document rows (a cascade); a trigger queues every stored file. Before the rows exist the claimed files are queued here.
    logError("apply_failed", error);
    if (userId) {
      try {
        await deps.auth.deleteUser(userId);
      } catch (cleanupError) {
        logError("apply_cleanup_failed", cleanupError);
      }
    }
    if (!committed) {
      try {
        await discardClaimed(db, claimedIds);
      } catch (cleanupError) {
        logError("apply_cleanup_failed", cleanupError);
      }
    }
    return { ok: false, code: "auth.genericError" };
  }
}

async function taken(deps: ApplyDeps, origin: string, fieldErrors: Partial<Record<ApplyField, FieldCode>>): Promise<ApplyResult> {
  await recordEvent(deps.db, "apply_clash_origin", origin, deps.now());
  return { ok: false, code: "taken", fieldErrors };
}
