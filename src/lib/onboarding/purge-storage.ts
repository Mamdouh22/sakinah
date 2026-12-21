import { createHash, timingSafeEqual } from "node:crypto";
import { asc, eq, inArray } from "drizzle-orm";
import { applicationDocuments, pendingUploads, storageDeletions } from "@/lib/db/schema";
import type { AppDb } from "@/lib/db/types";
import { sweepExpiredPendingUploads } from "./pending-uploads";
import type { DocumentStorage } from "./storage";

/**
 * The hourly storage job behind `POST /api/internal/purge-storage` (contracts/documents-and-storage.md "Removing files"):
 * the steps with everything passed in, so a test needs no network. It answers with counts only, never a path, an id or an
 * address (FR-012).
 *
 * Cites data-model.md `storage_deletions.storage_path`, `storage_deletions.attempts`, `pending_uploads.expires_at`.
 */

/** Files removed per round (contracts/documents-and-storage.md). */
export const DRAIN_BATCH_SIZE = 100;
/** Rounds per run, so one run always ends. What is left waits for the next hour. */
const MAX_BATCHES = 10;
/** A stored file no row owns is left alone for a day before it is swept (a crash between upload and save may still be settled). */
export const ORPHAN_AGE_MS = 24 * 60 * 60 * 1000;
const ORPHAN_SCAN_LIMIT = 500;

export type PurgeCounts = { drained: number; failed: number; sweptUploads: number; sweptOrphans: number };

export type PurgeDeps = {
  db: AppDb;
  storage: DocumentStorage;
  now: () => Date;
  /** `INTERNAL_JOB_SECRET`. Empty means the job is not set up, and every call is refused. */
  secret: string;
};

export type PurgeResult = { status: 404 } | { status: 200; counts: PurgeCounts };

/** Compares the two values by their hashes, so the time taken does not depend on how much of the secret matched. */
export function bearerMatches(authorization: string | null, secret: string): boolean {
  if (!secret || !authorization) return false;
  const match = /^Bearer (.+)$/.exec(authorization);
  if (!match) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(match[1]), digest(secret));
}

export async function purgeStorageCore(deps: PurgeDeps, authorization: string | null): Promise<PurgeResult> {
  // Any mismatch is the same answer as a page that does not exist.
  if (!bearerMatches(authorization, deps.secret)) return { status: 404 };
  const now = deps.now();

  // 1. Unclaimed uploads past their hour: the row goes, the file is queued.
  const sweptUploads = await sweepExpiredPendingUploads(deps.db, now);
  // 2. Files with no row at all, older than a day: queued.
  const sweptOrphans = await queueOrphans(deps, now);
  // 3. Remove every queued file.
  const { drained, failed } = await drainOutbox(deps);
  return { status: 200, counts: { drained, failed, sweptUploads, sweptOrphans } };
}

async function queueOrphans(deps: PurgeDeps, now: Date): Promise<number> {
  const old = await deps.storage.listOlderThan(new Date(now.getTime() - ORPHAN_AGE_MS), ORPHAN_SCAN_LIMIT);
  if (old.length === 0) return 0;
  const owned = new Set<string>();
  const queued = new Set<string>();
  for (let i = 0; i < old.length; i += DRAIN_BATCH_SIZE) {
    const chunk = old.slice(i, i + DRAIN_BATCH_SIZE);
    for (const row of await deps.db.select({ path: applicationDocuments.storagePath }).from(applicationDocuments).where(inArray(applicationDocuments.storagePath, chunk))) owned.add(row.path);
    for (const row of await deps.db.select({ path: storageDeletions.storagePath }).from(storageDeletions).where(inArray(storageDeletions.storagePath, chunk))) queued.add(row.path);
  }
  // A pending upload's file is named by its id, so an unclaimed row still owns its file.
  const pendingIds = new Set((await deps.db.select({ id: pendingUploads.id }).from(pendingUploads)).map((row) => row.id));
  const orphans = old.filter((path) => !owned.has(path) && !queued.has(path) && !pendingIds.has(path.slice(path.lastIndexOf("/") + 1)));
  if (orphans.length > 0) await deps.db.insert(storageDeletions).values(orphans.map((storagePath) => ({ storagePath })));
  return orphans.length;
}

async function drainOutbox(deps: PurgeDeps): Promise<{ drained: number; failed: number }> {
  let drained = 0;
  let failed = 0;
  const attempted = new Set<string>();
  for (let round = 0; round < MAX_BATCHES; round++) {
    const rows = (await deps.db.select().from(storageDeletions).orderBy(asc(storageDeletions.queuedAt), asc(storageDeletions.id)).limit(DRAIN_BATCH_SIZE + attempted.size)).filter((row) => !attempted.has(row.id)).slice(0, DRAIN_BATCH_SIZE);
    if (rows.length === 0) break;
    for (const row of rows) {
      attempted.add(row.id);
      const result = await deps.storage.delete(row.storagePath);
      if (result.ok) {
        // The row goes only once the file is confirmed gone. A missing file counts as gone (the storage says ok).
        await deps.db.delete(storageDeletions).where(eq(storageDeletions.id, row.id));
        drained += 1;
      } else {
        await deps.db.update(storageDeletions).set({ attempts: row.attempts + 1 }).where(eq(storageDeletions.id, row.id));
        failed += 1;
      }
    }
  }
  return { drained, failed };
}
