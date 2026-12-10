import { and, eq, inArray, sql, type SQL } from "drizzle-orm";
import { rateLimits } from "@/lib/db/schema";
import type { AppDb } from "@/lib/db/types";
import { RULES, check, strictest, type Bucket, type Decision, type LimitState } from "./policy";

/**
 * Storage for the counters (data-model.md `rate_limits`, contracts/rate-limits-and-sessions.md).
 * `recordEvent` is ONE atomic upsert per event, so two simultaneous failures are each counted once. The SQL in it
 * says the same thing as `record` in policy.ts, and tests/unit/db/rate-limit-store.test.ts checks the two agree.
 */

function ms(minutes: number): number {
  return minutes * 60_000;
}

/** Counts one event. During a block nothing is counted and the block is not extended. Returns the stored state. */
export async function recordEvent(db: AppDb, bucket: Bucket, keyHash: string, now: Date): Promise<LimitState> {
  const rule = RULES[bucket];
  const at = sql`${now.toISOString()}::timestamptz`;
  const windowLen = sql`(${ms(rule.windowMinutes)} * interval '1 millisecond')`;
  const gapLen: SQL | null = rule.minGapSeconds !== undefined ? sql`(${rule.minGapSeconds * 1000} * interval '1 millisecond')` : null;
  const limit = rule.limit;

  // The row as it was before this event.
  const blocked = sql`COALESCE(${rateLimits.blockedUntil} > ${at}, false)`;
  const fresh = sql`(${at} >= ${rateLimits.windowStartedAt} + ${windowLen})`;
  const newFailures = sql`(CASE WHEN ${blocked} THEN ${rateLimits.failures} WHEN ${fresh} THEN 1 ELSE ${rateLimits.failures} + 1 END)`;
  const newWindow = sql`(CASE WHEN ${blocked} THEN ${rateLimits.windowStartedAt} WHEN ${fresh} THEN ${at} ELSE ${rateLimits.windowStartedAt} END)`;
  const limitBlock =
    rule.block === "windowEnd" ? sql`(${newWindow} + ${windowLen})` : sql`(${at} + (${ms(rule.block)} * interval '1 millisecond'))`;
  const gapBlock = gapLen ? sql`(${at} + ${gapLen})` : sql`NULL::timestamptz`;
  const newBlocked = sql`(CASE WHEN ${blocked} THEN ${rateLimits.blockedUntil} WHEN ${newFailures} >= ${limit} THEN ${limitBlock} ELSE ${gapBlock} END)`;

  // The first event for this bucket and key (1 is below every limit here, so only the gap can block).
  const firstBlocked = gapLen ? sql`(${at} + ${gapLen})` : sql`NULL::timestamptz`;

  const result = await db.execute(sql`
    INSERT INTO rate_limits (bucket, key_hash, failures, window_started_at, blocked_until)
    VALUES (${bucket}, ${keyHash}, 1, ${at}, ${firstBlocked})
    ON CONFLICT (bucket, key_hash) DO UPDATE SET
      failures = ${newFailures},
      window_started_at = ${newWindow},
      blocked_until = ${newBlocked}
    RETURNING failures, window_started_at, blocked_until
  `);
  const rows = (Array.isArray(result) ? result : (result as unknown as { rows: unknown[] }).rows) as {
    failures: number;
    window_started_at: string | Date;
    blocked_until: string | Date | null;
  }[];
  const row = rows[0];
  return {
    failures: Number(row.failures),
    windowStartedAt: new Date(row.window_started_at),
    blockedUntil: row.blocked_until === null ? null : new Date(row.blocked_until),
  };
}

export async function getState(db: AppDb, bucket: Bucket, keyHash: string): Promise<LimitState | null> {
  const [row] = await db
    .select()
    .from(rateLimits)
    .where(and(eq(rateLimits.bucket, bucket), eq(rateLimits.keyHash, keyHash)))
    .limit(1);
  return row ? { failures: row.failures, windowStartedAt: row.windowStartedAt, blockedUntil: row.blockedUntil } : null;
}

/** Rule 1: the check runs first. Reads the row and applies the policy. Nothing is written. */
export async function checkBucket(db: AppDb, bucket: Bucket, keyHash: string, now: Date): Promise<Decision> {
  return check(bucket, await getState(db, bucket, keyHash), now);
}

/** Checks several buckets for one request (for example identifier and origin). The longest wait wins. */
export async function checkBuckets(db: AppDb, items: { bucket: Bucket; keyHash: string }[], now: Date): Promise<Decision> {
  return strictest(await Promise.all(items.map((i) => checkBucket(db, i.bucket, i.keyHash, now))));
}

/** Deletes the counters of the given buckets for each key (for example the email key and the mobile key of one account). */
export async function clearCounters(db: AppDb, buckets: readonly Bucket[], keyHashes: readonly string[]): Promise<void> {
  if (buckets.length === 0 || keyHashes.length === 0) return;
  await db.delete(rateLimits).where(and(inArray(rateLimits.bucket, [...buckets]), inArray(rateLimits.keyHash, [...keyHashes])));
}
