import { and, asc, eq, isNull } from "drizzle-orm";
import { applicationEmailMessage, type ApplicationEmailEvent } from "@/lib/email/templates";
import type { EmailMessage } from "@/lib/email/types";
import { notificationRecords, professionalApplications, profiles, reviewDecisions } from "@/lib/db/schema";
import type { AppDb } from "@/lib/db/types";
import { logError } from "@/lib/log";

/**
 * Email notifications of the onboarding slice (contracts/email-messages.md "Sending rules", research R-07).
 *
 * One record per `(event, application_id, version_no)`. The record is written as `queued` INSIDE the transaction of the
 * change it reports (`queueNotification`), so a rolled-back change leaves no record. The email itself is sent only after
 * the commit and after the response (`sendQueuedNotifications`, started with `after()` by the caller), and a failed send
 * only marks the record `failed` with a short code: it never touches a decision, a status or a role (FR-030).
 *
 * The record stores no address, reason, name or number. The email is built from the application at send time.
 *
 * Cites data-model.md `notification_records.event`, `notification_records.status`, `notification_records.failure_code`,
 * `notification_records.language`.
 */

export type NotificationEvent = ApplicationEmailEvent;

/** Anything with `insert`: the database or a transaction. */
type Writer = Pick<AppDb, "insert">;

export type QueueInput = { event: NotificationEvent; applicationId: string; versionNo: number; language: "ar" | "en" };

/** Writes the `queued` record. A second record for the same event, application and version is silently not made. */
export async function queueNotification(writer: Writer, input: QueueInput): Promise<void> {
  await writer
    .insert(notificationRecords)
    .values({ event: input.event, applicationId: input.applicationId, versionNo: input.versionNo, language: input.language })
    .onConflictDoNothing();
}

/** Runs the "send after the commit" hook. A problem in the hook is logged and never reaches the person or the decision. */
export function notifyAfterCommit(hook: (() => void) | undefined): void {
  try {
    hook?.();
  } catch (error) {
    logError("notify_schedule_failed", error);
  }
}

export type FailureCode = "send_failed" | "build_failed" | "no_recipient";

export type NotifyDeps = {
  db: AppDb;
  now: () => Date;
  /** The mailer. Returns false when the message could not be sent. */
  send: (message: EmailMessage) => Promise<boolean>;
  baseUrl: string;
  /** `ADMIN_NOTIFICATION_EMAIL`, empty until the owner sets it. */
  adminEmail: string;
};

/** The admin reads Arabic (contracts/email-messages.md). */
export const ADMIN_LANGUAGE = "ar" as const;

/**
 * Sends every `queued` record once. Each record is claimed first with one atomic update (`sent_at` is set when the try
 * starts), so two overlapping runs never send the same email twice. Returns counts only.
 */
export async function sendQueuedNotifications(deps: NotifyDeps): Promise<{ sent: number; failed: number }> {
  const { db } = deps;
  const queued = await db
    .select({ id: notificationRecords.id })
    .from(notificationRecords)
    .where(and(eq(notificationRecords.status, "queued"), isNull(notificationRecords.sentAt)))
    .orderBy(asc(notificationRecords.createdAt));

  let sent = 0;
  let failed = 0;
  for (const { id } of queued) {
    const [claimed] = await db
      .update(notificationRecords)
      .set({ sentAt: deps.now() })
      .where(and(eq(notificationRecords.id, id), eq(notificationRecords.status, "queued"), isNull(notificationRecords.sentAt)))
      .returning();
    if (!claimed) continue; // another run took it

    const outcome = await deliver(deps, claimed);
    if (outcome === "sent") {
      sent += 1;
      await db.update(notificationRecords).set({ status: "sent" }).where(eq(notificationRecords.id, id));
    } else {
      failed += 1;
      await db.update(notificationRecords).set({ status: "failed", failureCode: outcome }).where(eq(notificationRecords.id, id));
    }
  }
  return { sent, failed };
}

async function deliver(deps: NotifyDeps, record: typeof notificationRecords.$inferSelect): Promise<"sent" | FailureCode> {
  try {
    const message = await buildFor(deps, record);
    if (!message) return "no_recipient";
    return (await deps.send(message)) ? "sent" : "send_failed";
  } catch (error) {
    // The error is logged by name only; nothing about the person goes in the log or the record.
    logError("notification_failed", error, { event: record.event });
    return "build_failed";
  }
}

async function buildFor(deps: NotifyDeps, record: typeof notificationRecords.$inferSelect): Promise<EmailMessage | null> {
  const { db, baseUrl } = deps;
  if (record.event === "application_ready") {
    if (!deps.adminEmail) return null;
    return applicationEmailMessage({ event: record.event, to: deps.adminEmail, locale: ADMIN_LANGUAGE, baseUrl });
  }

  const [row] = await db
    .select({ email: profiles.email, language: profiles.preferredLanguage })
    .from(professionalApplications)
    .innerJoin(profiles, eq(profiles.id, professionalApplications.accountId))
    .where(eq(professionalApplications.id, record.applicationId))
    .limit(1);
  if (!row?.email) return null;

  // The admin's own words for this version, when the event has any.
  let text: string | null = null;
  if (record.event === "application_needs_info" || record.event === "application_rejected") {
    const [decision] = await db
      .select({ reason: reviewDecisions.reason })
      .from(reviewDecisions)
      .where(and(eq(reviewDecisions.applicationId, record.applicationId), eq(reviewDecisions.versionNo, record.versionNo)))
      .limit(1);
    text = decision?.reason ?? null;
  }
  // The record's language was taken from the applicant's preference when it was queued.
  const locale = record.language === "en" ? "en" : "ar";
  return applicationEmailMessage({ event: record.event, to: row.email, locale, baseUrl, text });
}

/** The applicant's preferred language, for the record written inside a decision's transaction. */
export async function applicantLanguage(reader: Pick<AppDb, "select">, accountId: string): Promise<"ar" | "en"> {
  const [row] = await reader.select({ language: profiles.preferredLanguage }).from(profiles).where(eq(profiles.id, accountId)).limit(1);
  return row?.language === "en" ? "en" : "ar";
}
