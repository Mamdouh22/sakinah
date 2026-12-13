import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { pendingUploads, storageDeletions } from "@/lib/db/schema";
import {
  PENDING_UPLOAD_LIFE_MS,
  claimPendingUploads,
  countPendingUploads,
  discardClaimed,
  recordPendingUpload,
  releaseClaims,
  sweepExpiredPendingUploads,
} from "@/lib/onboarding/pending-uploads";
import { createTestDb, type TestDb } from "../db/harness";

// data-model.md `pending_uploads` (R-04): record, claim once, sweep.
let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await t.db.delete(pendingUploads);
  await t.db.delete(storageDeletions);
});

const T0 = new Date("2026-12-13T10:00:00Z");
const minutes = (n: number) => new Date(T0.getTime() + n * 60_000);

async function record(over: Partial<Parameters<typeof recordPendingUpload>[1]> = {}) {
  return recordPendingUpload(t.db, {
    id: crypto.randomUUID(),
    applicationId: APP,
    accountId: null,
    kind: "certificate",
    contentType: "application/pdf",
    sizeBytes: 1000,
    now: T0,
    ...over,
  });
}
const APP = "11111111-1111-4111-8111-111111111111";
const OTHER_APP = "22222222-2222-4222-8222-222222222222";
const ACCOUNT = "33333333-3333-4333-8333-333333333333";
const OTHER_ACCOUNT = "44444444-4444-4444-8444-444444444444";

describe("recording", () => {
  it("expires one hour after the upload and starts unclaimed", async () => {
    const row = await record();
    expect(row.expiresAt.getTime() - T0.getTime()).toBe(PENDING_UPLOAD_LIFE_MS);
    expect(PENDING_UPLOAD_LIFE_MS).toBe(60 * 60 * 1000);
    expect(row.claimedAt).toBeNull();
  });

  it("counts a submission's unclaimed, unexpired uploads of one kind", async () => {
    await record({ kind: "identity" });
    await record();
    await record();
    await record({ applicationId: OTHER_APP });
    await record({ now: minutes(-120) }); // already expired
    expect(await countPendingUploads(t.db, { applicationId: APP, kind: "certificate", now: T0 })).toBe(2);
    expect(await countPendingUploads(t.db, { applicationId: APP, kind: "identity", now: T0 })).toBe(1);
  });
});

describe("claiming", () => {
  it("claims once: the second claim of the same file is refused", async () => {
    const a = await record({ kind: "identity" });
    const first = await claimPendingUploads(t.db, { applicationId: APP, accountId: null, items: [{ id: a.id, kind: "identity" }], now: minutes(5) });
    expect(first?.map((r) => r.id)).toEqual([a.id]);
    expect(first?.[0].claimedAt).not.toBeNull();
    expect(await claimPendingUploads(t.db, { applicationId: APP, accountId: null, items: [{ id: a.id, kind: "identity" }], now: minutes(6) })).toBeNull();
  });

  it("refuses a claim after the upload expired", async () => {
    const a = await record();
    const late = new Date(T0.getTime() + PENDING_UPLOAD_LIFE_MS + 1);
    expect(await claimPendingUploads(t.db, { applicationId: APP, accountId: null, items: [{ id: a.id, kind: "certificate" }], now: late })).toBeNull();
  });

  it("refuses a claim that carries a different application id", async () => {
    const a = await record();
    expect(await claimPendingUploads(t.db, { applicationId: OTHER_APP, accountId: null, items: [{ id: a.id, kind: "certificate" }], now: minutes(1) })).toBeNull();
  });

  it("refuses a claim by a different account, and by a visitor for a signed-in upload", async () => {
    const own = await record({ accountId: ACCOUNT });
    const claim = (accountId: string | null) => claimPendingUploads(t.db, { applicationId: APP, accountId, items: [{ id: own.id, kind: "certificate" }], now: minutes(1) });
    expect(await claim(OTHER_ACCOUNT)).toBeNull();
    expect(await claim(null)).toBeNull();
    expect(await claim(ACCOUNT)).toHaveLength(1);
  });

  it("refuses a signed-in claim of a visitor's upload", async () => {
    const visitor = await record({ accountId: null });
    expect(await claimPendingUploads(t.db, { applicationId: APP, accountId: ACCOUNT, items: [{ id: visitor.id, kind: "certificate" }], now: minutes(1) })).toBeNull();
  });

  it("refuses a file claimed as the wrong kind", async () => {
    const cert = await record({ kind: "certificate" });
    expect(await claimPendingUploads(t.db, { applicationId: APP, accountId: null, items: [{ id: cert.id, kind: "identity" }], now: minutes(1) })).toBeNull();
  });

  it("claims nothing when one of several files cannot be claimed", async () => {
    const good = await record({ kind: "identity" });
    const missing = crypto.randomUUID();
    const result = await claimPendingUploads(t.db, {
      applicationId: APP,
      accountId: null,
      items: [
        { id: good.id, kind: "identity" },
        { id: missing, kind: "certificate" },
      ],
      now: minutes(1),
    });
    expect(result).toBeNull();
    // The good file is still free to be claimed by a corrected submission.
    expect(await claimPendingUploads(t.db, { applicationId: APP, accountId: null, items: [{ id: good.id, kind: "identity" }], now: minutes(2) })).toHaveLength(1);
  });

  it("two simultaneous claims of one file: exactly one wins", async () => {
    const a = await record();
    const claim = () => claimPendingUploads(t.db, { applicationId: APP, accountId: null, items: [{ id: a.id, kind: "certificate" }], now: minutes(1) });
    const results = await Promise.all([claim(), claim()]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it("an empty list claims nothing and returns an empty list", async () => {
    expect(await claimPendingUploads(t.db, { applicationId: APP, accountId: null, items: [], now: T0 })).toEqual([]);
  });

  it("release makes a claimed file claimable again; discard removes it and queues its file", async () => {
    const a = await record();
    const b = await record();
    await claimPendingUploads(t.db, { applicationId: APP, accountId: null, items: [{ id: a.id, kind: "certificate" }, { id: b.id, kind: "certificate" }], now: minutes(1) });
    await releaseClaims(t.db, [a.id]);
    expect(await claimPendingUploads(t.db, { applicationId: APP, accountId: null, items: [{ id: a.id, kind: "certificate" }], now: minutes(2) })).toHaveLength(1);

    await discardClaimed(t.db, [b.id]);
    expect(await t.db.select().from(pendingUploads)).toHaveLength(1);
    expect((await t.db.select().from(storageDeletions)).map((r) => r.storagePath)).toEqual([`applications/${APP}/${b.id}`]);
  });
});

describe("the sweep", () => {
  it("removes unclaimed expired rows, queues their files, and leaves claimed and fresh rows", async () => {
    const expired = await record({ now: minutes(-120) });
    const fresh = await record();
    const claimed = await record({ now: minutes(-120) });
    // A claim made while it was still alive.
    await claimPendingUploads(t.db, { applicationId: APP, accountId: null, items: [{ id: claimed.id, kind: "certificate" }], now: minutes(-100) });

    const removed = await sweepExpiredPendingUploads(t.db, T0);
    expect(removed).toBe(1);
    const left = (await t.db.select().from(pendingUploads)).map((r) => r.id).sort();
    expect(left).toEqual([fresh.id, claimed.id].sort());
    expect((await t.db.select().from(storageDeletions)).map((r) => r.storagePath)).toEqual([`applications/${APP}/${expired.id}`]);
    // Running it again removes nothing more.
    expect(await sweepExpiredPendingUploads(t.db, T0)).toBe(0);
  });
});
