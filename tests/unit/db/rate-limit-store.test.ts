import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { CLEARED_BY_RESET, CLEARED_BY_SIGN_IN, RULES, BUCKETS, check, record, type Bucket, type LimitState } from "@/lib/rate-limit/policy";
import { identifierKey } from "@/lib/rate-limit/keys";
import { checkBucket, checkBuckets, clearCounters, getState, recordEvent } from "@/lib/rate-limit/store";
import { rateLimits } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "./harness";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await t.db.delete(rateLimits);
});

const T0 = new Date("2026-12-10T10:00:00Z");
const at = (ms: number) => new Date(T0.getTime() + ms);
const MIN = 60_000;
const KEY = "key-a";

describe("count to the limit, then block", () => {
  it("counts each failure and blocks at the fifth sign-in failure for 15 minutes", async () => {
    for (let i = 1; i <= 4; i++) {
      const s = await recordEvent(t.db, "signin_identifier", KEY, at(i * 1000));
      expect(s.failures).toBe(i);
      expect(s.blockedUntil).toBeNull();
      expect((await checkBucket(t.db, "signin_identifier", KEY, at(i * 1000))).allowed).toBe(true);
    }
    const fifth = await recordEvent(t.db, "signin_identifier", KEY, at(5000));
    expect(fifth.failures).toBe(5);
    expect(fifth.blockedUntil).toEqual(at(5000 + 15 * MIN));
    expect(await checkBucket(t.db, "signin_identifier", KEY, at(6000))).toEqual({ allowed: false, kind: "paused", retryInMinutes: 15 });
  });

  it("the block ends exactly when it says, and the next failure starts a new window", async () => {
    for (let i = 1; i <= 5; i++) await recordEvent(t.db, "signin_identifier", KEY, at(i * 1000));
    const end = at(5000 + 15 * MIN);
    expect((await checkBucket(t.db, "signin_identifier", KEY, new Date(end.getTime() - 1))).allowed).toBe(false);
    expect((await checkBucket(t.db, "signin_identifier", KEY, end)).allowed).toBe(true);
    const next = await recordEvent(t.db, "signin_identifier", KEY, end);
    expect(next.failures).toBe(1);
    expect(next.windowStartedAt).toEqual(end);
    expect(next.blockedUntil).toBeNull();
  });
});

describe("no extension during the block", () => {
  it("events during a block change nothing", async () => {
    for (let i = 1; i <= 5; i++) await recordEvent(t.db, "signin_identifier", KEY, at(i * 1000));
    const before = await getState(t.db, "signin_identifier", KEY);
    const during = await recordEvent(t.db, "signin_identifier", KEY, at(10 * MIN));
    const after = await getState(t.db, "signin_identifier", KEY);
    expect(during).toEqual(before);
    expect(after).toEqual(before);
    expect(after!.failures).toBe(5);
  });
});

describe("window reset after the window", () => {
  it("an event after the window starts again at 1, with the window starting at that event", async () => {
    await recordEvent(t.db, "signin_identifier", KEY, at(0));
    await recordEvent(t.db, "signin_identifier", KEY, at(1000));
    const late = await recordEvent(t.db, "signin_identifier", KEY, at(15 * MIN));
    expect(late.failures).toBe(1);
    expect(late.windowStartedAt).toEqual(at(15 * MIN));
    // just inside the window the count keeps growing
    await t.db.delete(rateLimits);
    await recordEvent(t.db, "signin_identifier", KEY, at(0));
    expect((await recordEvent(t.db, "signin_identifier", KEY, at(15 * MIN - 1))).failures).toBe(2);
  });
});

describe("clear for both keys of an account", () => {
  it("a sign-in clears the email key and the mobile key counters, and not the origin counter", async () => {
    const emailKey = identifierKey("secret", "someone@example.com");
    const mobileKey = identifierKey("secret", "01012345678");
    const originKeyHash = "origin-1";
    for (let i = 1; i <= 3; i++) {
      await recordEvent(t.db, "signin_identifier", emailKey, at(i * 1000));
      await recordEvent(t.db, "signin_identifier", mobileKey, at(i * 1000));
      await recordEvent(t.db, "signin_origin", originKeyHash, at(i * 1000));
    }
    await clearCounters(t.db, CLEARED_BY_SIGN_IN, [emailKey, mobileKey]);
    expect(await getState(t.db, "signin_identifier", emailKey)).toBeNull();
    expect(await getState(t.db, "signin_identifier", mobileKey)).toBeNull();
    expect((await getState(t.db, "signin_origin", originKeyHash))!.failures).toBe(3);
  });

  it("a completed reset also clears the reset counters of both keys", async () => {
    const [a, b] = ["key-email", "key-mobile"];
    for (const k of [a, b]) {
      await recordEvent(t.db, "signin_identifier", k, at(0));
      await recordEvent(t.db, "reset_identifier", k, at(0));
      await recordEvent(t.db, "reset_origin", k, at(0));
    }
    await clearCounters(t.db, CLEARED_BY_RESET, [a, b]);
    for (const k of [a, b]) {
      expect(await getState(t.db, "signin_identifier", k)).toBeNull();
      expect(await getState(t.db, "reset_identifier", k)).toBeNull();
      expect(await getState(t.db, "reset_origin", k)).not.toBeNull();
    }
  });

  it("clearing with nothing to clear is fine", async () => {
    await expect(clearCounters(t.db, [], ["x"])).resolves.toBeUndefined();
    await expect(clearCounters(t.db, ["signin_identifier"], [])).resolves.toBeUndefined();
    await expect(clearCounters(t.db, ["signin_identifier"], ["missing"])).resolves.toBeUndefined();
  });
});

describe("concurrent failures are each counted once", () => {
  it("20 failures at the same moment leave a count of 5 on the first window and one block", async () => {
    // 20 simultaneous requests: the first four count, the fifth sets the block, the other fifteen find the block and count nothing.
    const results = await Promise.all(Array.from({ length: 20 }, () => recordEvent(t.db, "signin_identifier", KEY, at(0))));
    const row = await getState(t.db, "signin_identifier", KEY);
    expect(row!.failures).toBe(5);
    expect(row!.blockedUntil).toEqual(at(15 * MIN));
    expect(results.filter((r) => r.failures === 5)).toHaveLength(16); // the fifth, and the fifteen that saw the block
    expect(new Set(results.map((r) => r.failures))).toEqual(new Set([1, 2, 3, 4, 5]));
    // each count from 1 to 4 was handed out exactly once
    for (const n of [1, 2, 3, 4]) expect(results.filter((r) => r.failures === n)).toHaveLength(1);
  });

  it("3 simultaneous failures count as 3 below the limit", async () => {
    await Promise.all([1, 2, 3].map(() => recordEvent(t.db, "signin_origin", KEY, at(0))));
    expect((await getState(t.db, "signin_origin", KEY))!.failures).toBe(3);
  });
});

describe("a minimum gap and checking several buckets", () => {
  it("a second confirmation email within a minute is a cooldown, and the fifth blocks until the hour ends", async () => {
    await recordEvent(t.db, "confirm_target", KEY, at(0));
    expect(await checkBucket(t.db, "confirm_target", KEY, at(20_000))).toEqual({ allowed: false, kind: "cooldown", retryInSeconds: 40 });
    expect((await checkBucket(t.db, "confirm_target", KEY, at(60_000))).allowed).toBe(true);
    for (let i = 1; i <= 4; i++) await recordEvent(t.db, "confirm_target", KEY, at(i * 61_000));
    const state = await getState(t.db, "confirm_target", KEY);
    expect(state!.failures).toBe(5);
    expect(state!.blockedUntil).toEqual(at(60 * MIN));
  });

  it("the strictest decision wins when identifier and origin are both checked", async () => {
    for (let i = 1; i <= 5; i++) await recordEvent(t.db, "signin_identifier", "id-1", at(i * 1000));
    await recordEvent(t.db, "signin_origin", "origin-1", at(0));
    const d = await checkBuckets(t.db, [{ bucket: "signin_identifier", keyHash: "id-1" }, { bucket: "signin_origin", keyHash: "origin-1" }], at(6000));
    expect(d).toEqual({ allowed: false, kind: "paused", retryInMinutes: 15 });
    expect((await checkBuckets(t.db, [{ bucket: "signin_origin", keyHash: "origin-1" }], at(6000))).allowed).toBe(true);
  });
});

describe("the SQL and the pure policy say the same thing", () => {
  // The same event times for every bucket: bursts, a gap inside the window, then events after block and window ends.
  const times = [0, 500, 1000, 40_000, 61_000, 122_000, 183_000, 244_000, 305_000, 6 * MIN, 10 * MIN, 14 * MIN, 16 * MIN, 20 * MIN, 31 * MIN, 59 * MIN, 61 * MIN, 62 * MIN, 120 * MIN];
  for (const bucket of BUCKETS) {
    it(`${bucket}: same stored state after every event`, async () => {
      let policyState: LimitState | null = null;
      const key = `consistency-${bucket}`;
      // enough events to reach the limit of every bucket, then a few more after the blocks end
      const stream = [...times, ...Array.from({ length: RULES[bucket].limit + 2 }, (_, i) => 130 * MIN + i * 61_000)];
      for (const ms of stream) {
        const now = at(ms);
        policyState = record(bucket as Bucket, policyState, now);
        const sqlState = await recordEvent(t.db, bucket, key, now);
        expect(sqlState, `${bucket} at +${ms}ms`).toEqual(policyState);
        expect(await checkBucket(t.db, bucket, key, now)).toEqual(check(bucket, policyState, now));
      }
    });
  }
});
