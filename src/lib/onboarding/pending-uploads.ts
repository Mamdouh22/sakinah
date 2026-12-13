import { and, count, eq, gt, inArray, isNull, lte } from "drizzle-orm";
import { pendingUploads, storageDeletions, type PendingUpload } from "@/lib/db/schema";
import type { AppDb } from "@/lib/db/types";
import { documentPath } from "./storage";

/**
 * Pending uploads (data-model.md `pending_uploads`, research R-04): a file the upload route has already checked and
 * stored, that no submitted application owns yet. A submission claims each one once, atomically, before it expires.
 *
 * Cites data-model.md `pending_uploads.application_id`, `pending_uploads.account_id`, `pending_uploads.expires_at`,
 * `pending_uploads.claimed_at`, `pending_uploads.content_type`, `pending_uploads.size_bytes`.
 */

/** An unclaimed upload expires one hour after it was received (data-model.md `pending_uploads.expires_at`). */
export const PENDING_UPLOAD_LIFE_MS = 60 * 60 * 1000;

export type NewPendingUpload = {
  /** Minted by the upload route; it is also the end of the storage path and later the document id. */
  id: string;
  applicationId: string;
  /** The signed-in applicant who uploaded it, or null for a visitor. */
  accountId: string | null;
  kind: PendingUpload["kind"];
  contentType: string;
  sizeBytes: number;
  now: Date;
};

export async function recordPendingUpload(db: AppDb, input: NewPendingUpload): Promise<PendingUpload> {
  const [row] = await db
    .insert(pendingUploads)
    .values({
      id: input.id,
      applicationId: input.applicationId,
      accountId: input.accountId,
      kind: input.kind,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
      expiresAt: new Date(input.now.getTime() + PENDING_UPLOAD_LIFE_MS),
    })
    .returning();
  return row;
}

/** How many unclaimed, unexpired uploads of one kind this submission already has (for the one-identity and five-certificate limits). */
export async function countPendingUploads(db: AppDb, input: { applicationId: string; kind: PendingUpload["kind"]; now: Date }): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(pendingUploads)
    .where(and(eq(pendingUploads.applicationId, input.applicationId), eq(pendingUploads.kind, input.kind), isNull(pendingUploads.claimedAt), gt(pendingUploads.expiresAt, input.now)));
  return Number(row?.n ?? 0);
}

class NotClaimable extends Error {}

export type ClaimRequest = {
  applicationId: string;
  /** The signed-in account that is submitting, or null for a visitor. An upload is claimable only by the same one. */
  accountId: string | null;
  items: { id: string; kind: PendingUpload["kind"] }[];
  now: Date;
};

/**
 * Claims every listed upload in one transaction, or none. Each must be unclaimed, unexpired, of the same application,
 * the same owner and the named kind. One UPDATE decides a race: the loser finds the row already claimed and gets null.
 */
export async function claimPendingUploads(db: AppDb, request: ClaimRequest): Promise<PendingUpload[] | null> {
  if (request.items.length === 0) return [];
  const ids = request.items.map((item) => item.id);
  if (new Set(ids).size !== ids.length) return null;
  try {
    return await db.transaction(async (tx) => {
      const rows = await tx
        .update(pendingUploads)
        .set({ claimedAt: request.now })
        .where(
          and(
            inArray(pendingUploads.id, ids),
            eq(pendingUploads.applicationId, request.applicationId),
            isNull(pendingUploads.claimedAt),
            gt(pendingUploads.expiresAt, request.now),
            request.accountId === null ? isNull(pendingUploads.accountId) : eq(pendingUploads.accountId, request.accountId),
          ),
        )
        .returning();
      const allMatch = rows.length === request.items.length && request.items.every((item) => rows.find((row) => row.id === item.id)?.kind === item.kind);
      if (!allMatch) throw new NotClaimable();
      return rows;
    });
  } catch (error) {
    if (error instanceof NotClaimable) return null;
    throw error;
  }
}

/** Makes claimed uploads claimable again (a clash was found after the claim, so the person can correct the form and send again). */
export async function releaseClaims(db: AppDb, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await db.update(pendingUploads).set({ claimedAt: null }).where(inArray(pendingUploads.id, ids));
}

/** Removes uploads for good and queues their stored files for deletion (a submission failed after it claimed them). */
export async function discardClaimed(db: AppDb, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await db.transaction(async (tx) => {
    const rows = await tx.delete(pendingUploads).where(inArray(pendingUploads.id, ids)).returning({ id: pendingUploads.id, applicationId: pendingUploads.applicationId });
    if (rows.length > 0) await tx.insert(storageDeletions).values(rows.map((row) => ({ storagePath: documentPath(row.applicationId, row.id) })));
  });
}

/**
 * The sweep: removes unclaimed uploads that have expired and queues their files for deletion. Claimed rows stay (their
 * file now belongs to a document row). Returns how many rows it removed. The hourly job that calls this is Stage 7.
 */
export async function sweepExpiredPendingUploads(db: AppDb, now: Date): Promise<number> {
  return db.transaction(async (tx) => {
    const rows = await tx
      .delete(pendingUploads)
      .where(and(isNull(pendingUploads.claimedAt), lte(pendingUploads.expiresAt, now)))
      .returning({ id: pendingUploads.id, applicationId: pendingUploads.applicationId });
    if (rows.length > 0) await tx.insert(storageDeletions).values(rows.map((row) => ({ storagePath: documentPath(row.applicationId, row.id) })));
    return rows.length;
  });
}
