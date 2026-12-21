import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { applicationDocuments, pendingUploads, storageDeletions } from "@/lib/db/schema";
import { bearerMatches, DRAIN_BATCH_SIZE, ORPHAN_AGE_MS, purgeStorageCore, type PurgeDeps } from "@/lib/onboarding/purge-storage";
import { documentPath, InMemoryDocumentStorage } from "@/lib/onboarding/storage";
import { createTestDb, type TestDb } from "../db/harness";
import { recordPendingUpload } from "@/lib/onboarding/pending-uploads";
import { resetOnboarding, seedApplicant } from "./seed";

/**
 * The storage job behind POST /api/internal/purge-storage (contracts/documents-and-storage.md "Removing files"), with the
 * fake storage. The route file is a thin wrapper: it reads the header and calls this.
 */
let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

const NOW = new Date("2026-12-14T12:00:00Z");
const SECRET = "test-job-secret-that-is-long-enough-0123456789";
const HOUR = 3_600_000;
let storage: InMemoryDocumentStorage;

beforeEach(async () => {
  await resetOnboarding(t);
  storage = new InMemoryDocumentStorage(() => NOW);
});

const deps = (over: Partial<PurgeDeps> = {}): PurgeDeps => ({ db: t.db, storage, now: () => NOW, secret: SECRET, ...over });
const run = async (d = deps(), header: string | null = `Bearer ${SECRET}`) => {
  const result = await purgeStorageCore(d, header);
  if (result.status !== 200) throw new Error("expected the job to run");
  return result.counts;
};
const queue = async (paths: string[]) => {
  if (paths.length > 0) await t.db.insert(storageDeletions).values(paths.map((storagePath) => ({ storagePath })));
};
const bytes = Uint8Array.from([1, 2, 3]);

describe("the bearer check", () => {
  it.each([
    ["no header", null],
    ["an empty header", ""],
    ["the wrong secret", "Bearer not-the-secret"],
    ["the secret without the word Bearer", SECRET],
    ["another scheme", `Basic ${SECRET}`],
    ["a longer value", `Bearer ${SECRET}x`],
    ["a shorter value", `Bearer ${SECRET.slice(0, -1)}`],
  ])("answers 404 for %s, and does nothing", async (_label, header) => {
    await queue(["applications/a/b"]);
    await storage.put("applications/a/b", bytes, "image/jpeg");
    expect(await purgeStorageCore(deps(), header)).toEqual({ status: 404 });
    expect(await t.db.select().from(storageDeletions)).toHaveLength(1);
    expect(storage.files.size).toBe(1);
  });

  it("answers 404 for every call while no secret is set, even to a matching empty bearer", async () => {
    expect(await purgeStorageCore(deps({ secret: "" }), "Bearer ")).toEqual({ status: 404 });
    expect(await purgeStorageCore(deps({ secret: "" }), "Bearer x")).toEqual({ status: 404 });
    expect(bearerMatches("Bearer ", "")).toBe(false);
  });

  it("compares in constant time: through timingSafeEqual on equal-length digests, never ===", async () => {
    const source = (await import("node:fs")).readFileSync("src/lib/onboarding/purge-storage.ts", "utf8");
    expect(source).toContain("timingSafeEqual");
    expect(source).not.toMatch(/===\s*secret|secret\s*===|authorization\s*===/);
  });

  it("accepts the right secret", async () => {
    expect((await purgeStorageCore(deps(), `Bearer ${SECRET}`)).status).toBe(200);
  });
});

describe("draining the outbox", () => {
  it("removes each queued file, deletes its row, and counts it", async () => {
    const paths = ["applications/a/1", "applications/a/2", "applications/b/3"];
    for (const p of paths) await storage.put(p, bytes, "image/jpeg");
    await queue(paths);
    expect(await run()).toEqual({ drained: 3, failed: 0, sweptUploads: 0, sweptOrphans: 0 });
    expect(storage.files.size).toBe(0);
    expect(await t.db.select().from(storageDeletions)).toHaveLength(0);
  });

  it("works in batches of 100: 250 queued files are all removed in one run", async () => {
    expect(DRAIN_BATCH_SIZE).toBe(100);
    const paths = Array.from({ length: 250 }, (_, i) => `applications/a/${i}`);
    for (const p of paths) await storage.put(p, bytes, "image/jpeg");
    await queue(paths);
    const deleteSpy = vi.spyOn(storage, "delete");
    const counts = await run();
    expect(counts.drained).toBe(250);
    expect(deleteSpy).toHaveBeenCalledTimes(250);
    expect(await t.db.select().from(storageDeletions)).toHaveLength(0);
  });

  it("counts a file that is already gone as deleted", async () => {
    await queue(["applications/a/never-stored"]);
    expect(await run()).toMatchObject({ drained: 1, failed: 0 });
    expect(await t.db.select().from(storageDeletions)).toHaveLength(0);
  });

  it("keeps a file that failed in the queue and raises its attempts, while the others are removed", async () => {
    const paths = ["applications/a/ok1", "applications/a/bad", "applications/a/ok2"];
    for (const p of paths) await storage.put(p, bytes, "image/jpeg");
    await queue(paths);
    storage.failDeleteFor.add("applications/a/bad");

    expect(await run()).toMatchObject({ drained: 2, failed: 1 });
    const left = await t.db.select().from(storageDeletions);
    expect(left).toHaveLength(1);
    expect(left[0]).toMatchObject({ storagePath: "applications/a/bad", attempts: 1 });
    expect(storage.files.has("applications/a/bad")).toBe(true);

    // The next hour tries it again; it is not tried twice in one run.
    expect(await run()).toMatchObject({ drained: 0, failed: 1 });
    expect((await t.db.select().from(storageDeletions))[0].attempts).toBe(2);
    storage.failDeleteFor.clear();
    expect(await run()).toMatchObject({ drained: 1, failed: 0 });
    expect(await t.db.select().from(storageDeletions)).toHaveLength(0);
  });

  it("a failing file at the head of the queue does not stop later batches", async () => {
    const paths = Array.from({ length: 120 }, (_, i) => `applications/a/${String(i).padStart(3, "0")}`);
    for (const p of paths) await storage.put(p, bytes, "image/jpeg");
    for (const p of paths.slice(0, 100)) storage.failDeleteFor.add(p);
    await queue(paths);
    expect(await run()).toMatchObject({ drained: 20, failed: 100 });
  });
});

describe("the sweeps", () => {
  it("removes unclaimed uploads older than an hour, and their files, but not a younger one or a claimed one", async () => {
    const appId = crypto.randomUUID();
    const old = await recordPendingUpload(t.db, { id: crypto.randomUUID(), applicationId: appId, accountId: null, kind: "identity", contentType: "image/jpeg", sizeBytes: 3, now: new Date(NOW.getTime() - 2 * HOUR) });
    const young = await recordPendingUpload(t.db, { id: crypto.randomUUID(), applicationId: appId, accountId: null, kind: "certificate", contentType: "image/jpeg", sizeBytes: 3, now: new Date(NOW.getTime() - 20 * 60_000) });
    const claimed = await recordPendingUpload(t.db, { id: crypto.randomUUID(), applicationId: appId, accountId: null, kind: "certificate", contentType: "image/jpeg", sizeBytes: 3, now: new Date(NOW.getTime() - 3 * HOUR) });
    await t.db.update(pendingUploads).set({ claimedAt: new Date(NOW.getTime() - 2 * HOUR) }).where(eq(pendingUploads.id, claimed.id));
    for (const u of [old, young, claimed]) await storage.put(documentPath(appId, u.id), bytes, "image/jpeg");

    expect(await run()).toEqual({ drained: 1, failed: 0, sweptUploads: 1, sweptOrphans: 0 });
    expect(storage.files.has(documentPath(appId, old.id))).toBe(false);
    expect(storage.files.has(documentPath(appId, young.id))).toBe(true);
    expect(storage.files.has(documentPath(appId, claimed.id))).toBe(true);
    expect((await t.db.select().from(pendingUploads)).map((u) => u.id).sort()).toEqual([young.id, claimed.id].sort());
  });

  it("removes files no row owns once they are older than 24 hours, and keeps every file that has an owner", async () => {
    const owned = await seedApplicant(t, { status: "under_review", storage });
    const ownedPaths = [owned.documentIds.identity, ...owned.documentIds.certificates].map((id) => documentPath(owned.applicationId!, id));
    const orphan = "applications/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const youngOrphan = "applications/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    await storage.put(orphan, bytes, "image/jpeg");
    await storage.put(youngOrphan, bytes, "image/jpeg");
    for (const p of [...ownedPaths, orphan]) storage.storedAt.set(p, new Date(NOW.getTime() - ORPHAN_AGE_MS - HOUR));
    storage.storedAt.set(youngOrphan, new Date(NOW.getTime() - 2 * HOUR));

    const counts = await run();
    expect(counts).toEqual({ drained: 1, failed: 0, sweptUploads: 0, sweptOrphans: 1 });
    expect(storage.files.has(orphan)).toBe(false);
    expect(storage.files.has(youngOrphan)).toBe(true);
    for (const p of ownedPaths) expect(storage.files.has(p)).toBe(true);
    expect(await t.db.select().from(applicationDocuments)).toHaveLength(ownedPaths.length);
  });

  it("does not queue an old file that already waits in the queue, or that a pending upload still owns", async () => {
    const queuedPath = "applications/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    await storage.put(queuedPath, bytes, "image/jpeg");
    storage.storedAt.set(queuedPath, new Date(NOW.getTime() - 3 * ORPHAN_AGE_MS));
    await queue([queuedPath]);
    const appId = crypto.randomUUID();
    const pending = await recordPendingUpload(t.db, { id: crypto.randomUUID(), applicationId: appId, accountId: null, kind: "identity", contentType: "image/jpeg", sizeBytes: 3, now: new Date(NOW.getTime() - 10 * 60_000) });
    await storage.put(documentPath(appId, pending.id), bytes, "image/jpeg");
    storage.storedAt.set(documentPath(appId, pending.id), new Date(NOW.getTime() - 3 * ORPHAN_AGE_MS));

    const counts = await run();
    expect(counts.sweptOrphans).toBe(0);
    expect(counts.drained).toBe(1);
    expect(storage.files.has(documentPath(appId, pending.id))).toBe(true);
  });
});

describe("what the job returns and logs", () => {
  it("returns only four counts", async () => {
    const counts = await run();
    expect(Object.keys(counts).sort()).toEqual(["drained", "failed", "sweptOrphans", "sweptUploads"]);
    expect(Object.values(counts).every((v) => typeof v === "number")).toBe(true);
  });

  it("writes nothing to the console, even when a delete fails", async () => {
    const spies = (["log", "error", "warn", "info"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
    await storage.put("applications/a/bad", bytes, "image/jpeg");
    await queue(["applications/a/bad"]);
    storage.failDeleteFor.add("applications/a/bad");
    await run();
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});
