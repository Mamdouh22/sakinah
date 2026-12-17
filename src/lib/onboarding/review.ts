import { eq } from "drizzle-orm";
import { uniqueViolation } from "@/lib/auth/accounts";
import type { AppDb } from "@/lib/db/types";
import { logError } from "@/lib/log";
import { professionalApplications, reviewDecisions } from "@/lib/db/schema";
import { validate } from "@/lib/validation";
import { approveApplication, findCurrentVersion, rejectApplication } from "./applications-repo";
import { applicantLanguage, notifyAfterCommit, queueNotification, type NotificationEvent } from "./notifications";
import { text } from "./read-input";
import { isUuid } from "./uploads";

/**
 * The decide core (contracts/application-actions.md `decideApplication`): the admin approves, asks for more information,
 * or rejects. The deciding admin is passed in by the action after `requireRole(["admin"])`; it is never read from the
 * request, and neither is a role, a status or an account id. One transaction does everything, exactly once:
 *
 *   lock the application → check `under_review` and the version → insert the decision → set the status → then per
 *   decision: approve (role and professional account), reject (role), needs-info (nothing more).
 *
 * Any failure rolls the whole transaction back and answers `review.tryAgain`. The roles are written by the repository's
 * `approveApplication` and `rejectApplication` only (research R-02).
 */
export type ReviewDeps = {
  db: AppDb;
  now: () => Date;
  /** The signed-in admin's id, from the session. */
  adminId: string;
  /** Called once after a decision has committed, so the email can be sent after the response. Never called on a refusal. */
  afterCommit?: () => void;
};

export type ReviewCode = "review.identityCheckRequired" | "review.alreadyDecided" | "review.notReviewable" | "review.tryAgain";
export type ReasonCode = "reason.tooShort" | "reason.tooLong";

export type ReviewResult = { ok: true } | { ok: false; code: ReviewCode } | { ok: false; code: ReasonCode; field: "reason" };

const DECISIONS = ["approve", "needs_info", "reject"] as const;
type Decision = (typeof DECISIONS)[number];

const EVENT_FOR: Record<Decision, NotificationEvent> = { approve: "application_approved", needs_info: "application_needs_info", reject: "application_rejected" };

const STATUS_AFTER = { approve: "approved", needs_info: "needs_info", reject: "rejected" } as const;

/** A tick box arrives as `true`, "true", "on" or "1". Anything else is not ticked. */
const ticked = (value: unknown) => value === true || value === "true" || value === "on" || value === "1";

/** A refusal found inside the transaction. Thrown so the transaction rolls back (nothing was written yet at that point). */
class Refused extends Error {
  constructor(readonly code: "review.alreadyDecided" | "review.notReviewable") {
    super(code);
  }
}

const refuse = (code: ReviewCode): ReviewResult => ({ ok: false, code });

export async function decideCore(deps: ReviewDeps, input: Record<string, unknown>): Promise<ReviewResult> {
  const { db, now, adminId } = deps;

  const applicationId = isUuid(input.applicationId) ? input.applicationId.toLowerCase() : null;
  const versionNo = typeof input.versionNo === "number" ? input.versionNo : typeof input.versionNo === "string" && /^\d{1,6}$/.test(input.versionNo) ? Number(input.versionNo) : null;
  const decision = DECISIONS.find((d) => d === input.decision) as Decision | undefined;
  if (!applicationId || versionNo === null || !Number.isInteger(versionNo) || versionNo < 1 || !decision) return refuse("review.notReviewable");

  const identityCheck = ticked(input.identityCheck);
  const licenceTicked = ticked(input.licenceCheck);

  // Field rules first. An approval needs the identity check; the licence check is never required (FR-015). The other two
  // decisions need a reason of 10 to 500 characters, kept exactly as written (only the ends are trimmed).
  let reason: string | null = null;
  if (decision === "approve") {
    if (!identityCheck) return refuse("review.identityCheckRequired");
  } else {
    const result = validate("reason", text(input.reason));
    if (!result.ok) return { ok: false, code: result.code as ReasonCode, field: "reason" };
    reason = result.value;
  }

  try {
    await db.transaction(async (tx) => {
      const [application] = await tx.select().from(professionalApplications).where(eq(professionalApplications.id, applicationId)).for("update");
      if (!application) throw new Refused("review.notReviewable");
      if (application.status === "awaiting_email") throw new Refused("review.notReviewable");
      // Under review and the version the admin saw: anything else means someone decided, or the applicant changed it.
      if (application.status !== "under_review" || application.currentVersion !== versionNo) throw new Refused("review.alreadyDecided");

      const version = await findCurrentVersion(tx, application.id, versionNo);
      if (!version) throw new Refused("review.alreadyDecided");
      const decidedAt = now();

      const [saved] = await tx
        .insert(reviewDecisions)
        .values({
          applicationId: application.id,
          versionNo,
          decision,
          reason,
          identityCheck,
          // Only a version with a licence number has a licence check to record.
          licenceCheck: version.licenceNumber === null ? null : licenceTicked,
          decidedBy: adminId,
          decidedAt,
        })
        .returning({ id: reviewDecisions.id });

      await tx
        .update(professionalApplications)
        .set({ status: STATUS_AFTER[decision], decidedAt: decision === "needs_info" ? null : decidedAt, updatedAt: decidedAt })
        .where(eq(professionalApplications.id, application.id));

      if (decision === "approve") await approveApplication(tx, { accountId: application.accountId, decisionId: saved.id, now: decidedAt });
      else if (decision === "reject") await rejectApplication(tx, { accountId: application.accountId });

      // The "queued" email record is part of the same transaction: no decision without it, no record without a decision.
      await queueNotification(tx, { event: EVENT_FOR[decision], applicationId: application.id, versionNo, language: await applicantLanguage(tx, application.accountId) });
    });
    // The email goes out after the commit. A failed email never changes the decision (FR-030).
    notifyAfterCommit(deps.afterCommit);
    return { ok: true };
  } catch (error) {
    if (error instanceof Refused) return refuse(error.code);
    // A second decision for this version that got past the lock: the unique index says the first one stands.
    if (uniqueViolation(error)?.includes("review_decisions_version")) return refuse("review.alreadyDecided");
    logError("review_failed", error);
    return refuse("review.tryAgain");
  }
}
