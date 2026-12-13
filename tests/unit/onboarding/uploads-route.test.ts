import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { professionalApplications, pendingUploads, profiles, rateLimits } from "@/lib/db/schema";
import { MAX_DOCUMENT_BYTES } from "@/lib/onboarding/file-check";
import { InMemoryDocumentStorage } from "@/lib/onboarding/storage";
import { uploadCore, type UploadDeps, type UploadResult } from "@/lib/onboarding/uploads";
import { originKey } from "@/lib/rate-limit/keys";
import { recordEvent } from "@/lib/rate-limit/store";
import { createTestDb, type TestDb } from "../db/harness";

/**
 * The upload core behind POST /api/uploads (contracts/application-actions.md "Upload one file"), with the fake storage.
 * The route file is a thin wrapper: it reads the form and the session and calls this.
 */
let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

const T0 = new Date("2026-12-13T10:00:00Z");
const SECRET = "test-secret-not-real";
const ORIGIN = "203.0.113.9";
const APP = "11111111-1111-4111-8111-111111111111";

let storage: InMemoryDocumentStorage;
beforeEach(async () => {
  storage = new InMemoryDocumentStorage();
  await t.db.delete(pendingUploads);
  await t.db.delete(rateLimits);
  await t.pg.exec("DELETE FROM auth.users");
});

function deps(account: UploadDeps["account"] = null, over: Partial<UploadDeps> = {}): UploadDeps {
  return { db: t.db, storage, hmacSecret: SECRET, now: () => T0, originAddress: ORIGIN, account, ...over };
}

const jpg = (length = 200) => Uint8Array.from({ length }, (_, i) => (i < 3 ? [0xff, 0xd8, 0xff][i] : i % 251));
const png = () => Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const pdf = () => new TextEncoder().encode("%PDF-1.4\n1 0 obj\n<< /Type /Page >>\nendobj\n%%EOF");
const encryptedPdf = () => new TextEncoder().encode("%PDF-1.4\n<< /Type /Page >>\n<< /Encrypt 5 0 R >>\n%%EOF");

const upload = (d: UploadDeps, bytes: Uint8Array, kind: unknown = "identity", applicationId: unknown = APP) => uploadCore(d, { bytes, kind, applicationId });
const failure = (r: UploadResult) => {
  if (r.ok) throw new Error("expected a refusal");
  return r;
};

describe("good files", () => {
  it("stores a JPG, a PNG and a PDF at applications/<application>/<upload> and records a pending row", async () => {
    const results = [await upload(deps(), jpg(), "identity"), await upload(deps(), png(), "certificate"), await upload(deps(), pdf(), "certificate")];
    const types = ["image/jpeg", "image/png", "application/pdf"];
    results.forEach((r, i) => {
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.applicationId).toBe(APP);
      expect(r.contentType).toBe(types[i]);
      expect(storage.files.get(`applications/${APP}/${r.uploadId}`)?.contentType).toBe(types[i]);
    });
    const rows = await t.db.select().from(pendingUploads);
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.accountId === null && r.claimedAt === null)).toBe(true);
    expect(rows.every((r) => r.expiresAt.getTime() === T0.getTime() + 3_600_000)).toBe(true);
  });

  it("accepts a file of exactly 4 MB", async () => {
    const result = await upload(deps(), jpg(MAX_DOCUMENT_BYTES));
    expect(result.ok).toBe(true);
  });

  it("mints an application id when none is sent, and the answer carries it", async () => {
    const result = await uploadCore(deps(), { bytes: jpg(), kind: "identity" });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.applicationId).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe("bad files are refused and nothing is stored", () => {
  const cases: [string, Uint8Array, string][] = [
    ["a renamed file (text, whatever its name)", new TextEncoder().encode("just some text, not a picture"), "file.wrongType"],
    ["an empty file", new Uint8Array(0), "file.empty"],
    ["an unreadable PDF", encryptedPdf(), "file.unreadable"],
    ["a file one byte over 4 MB", jpg(MAX_DOCUMENT_BYTES + 1), "file.tooLarge"],
  ];
  for (const [name, bytes, code] of cases) {
    it(`${name} gives ${code}`, async () => {
      const result = failure(await upload(deps(), bytes));
      expect(result.code).toBe(code);
      expect(storage.files.size).toBe(0);
      expect(await t.db.select().from(pendingUploads)).toHaveLength(0);
    });
  }

  it("refuses a second identity document and a sixth certificate", async () => {
    expect((await upload(deps(), jpg(), "identity")).ok).toBe(true);
    expect(failure(await upload(deps(), jpg(), "identity")).code).toBe("file.identityTooMany");
    for (let i = 0; i < 5; i++) expect((await upload(deps(), jpg(), "certificate")).ok).toBe(true);
    expect(failure(await upload(deps(), jpg(), "certificate")).code).toBe("certificates.tooMany");
    expect(storage.files.size).toBe(6);
    expect(await t.db.select().from(pendingUploads)).toHaveLength(6);
  });

  it("refuses a kind that is not identity or certificate, and an application id that is not an id", async () => {
    expect(failure(await upload(deps(), jpg(), "receipt")).code).toBe("apply.uploadInvalid");
    expect(failure(await upload(deps(), jpg(), "identity", "../other")).code).toBe("apply.uploadInvalid");
    expect(storage.files.size).toBe(0);
  });

  it("stores nothing when the storage itself fails", async () => {
    const failing = Object.assign(new InMemoryDocumentStorage(), { put: async () => ({ ok: false as const }) });
    const result = failure(await upload(deps(null, { storage: failing }), jpg()));
    expect(result.code).toBe("auth.genericError");
    expect(await t.db.select().from(pendingUploads)).toHaveLength(0);
  });
});

describe("limits", () => {
  it("answers auth.paused with a wait once the origin has used its uploads", async () => {
    const key = originKey(SECRET, ORIGIN);
    for (let i = 0; i < 40; i++) await recordEvent(t.db, "upload_origin", key, T0);
    const result = failure(await upload(deps(), jpg()));
    expect(result.code).toBe("auth.paused");
    expect(result.retryInMinutes).toBe(60);
    expect(storage.files.size).toBe(0);
  });
});

describe("who may upload", () => {
  async function account(role: "client" | "applicant" | "rejected" | "professional" | "admin") {
    const id = await t.createAuthUser();
    await t.db.insert(profiles).values({ id, fullName: "Mona Ahmed", email: `${id}@example.test`, mobile: `+2010${Math.floor(Math.random() * 1e8).toString().padStart(8, "0")}`, role, preferredLanguage: "ar", termsAcceptedAt: T0 });
    return id;
  }
  async function application(accountId: string, status: "awaiting_email" | "under_review" | "needs_info" | "rejected") {
    const [row] = await t.db.insert(professionalApplications).values({ accountId, professionalType: "therapist", status }).returning();
    return row.id;
  }

  it("refuses a signed-in client, professional and admin", async () => {
    for (const role of ["client", "professional", "admin"] as const) {
      const id = await account(role);
      expect(failure(await upload(deps({ id, role }), jpg())).code, role).toBe("apply.uploadNotAllowed");
    }
    expect(storage.files.size).toBe(0);
  });

  it("refuses an applicant whose application is not waiting for more information", async () => {
    for (const status of ["awaiting_email", "under_review"] as const) {
      const id = await account("applicant");
      await application(id, status);
      expect(failure(await upload(deps({ id, role: "applicant" }), jpg())).code, status).toBe("apply.uploadNotAllowed");
    }
  });

  it("lets an applicant who needs to send more information upload, for their own application only", async () => {
    const id = await account("applicant");
    const appId = await application(id, "needs_info");
    const result = await uploadCore(deps({ id, role: "applicant" }), { bytes: jpg(), kind: "identity" });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.applicationId).toBe(appId);
    const [row] = await t.db.select().from(pendingUploads);
    expect(row.accountId).toBe(id);
    expect(failure(await upload(deps({ id, role: "applicant" }), jpg(), "certificate", APP)).code).toBe("apply.uploadNotAllowed");
  });

  it("lets a rejected account upload for a new application", async () => {
    const id = await account("rejected");
    await application(id, "rejected");
    const result = await upload(deps({ id, role: "rejected" }), jpg());
    expect(result.ok).toBe(true);
    expect((await t.db.select().from(pendingUploads))[0].accountId).toBe(id);
  });

  it("refuses a visitor who names the id of an application that already exists", async () => {
    const id = await account("applicant");
    const appId = await application(id, "under_review");
    expect(failure(await upload(deps(), jpg(), "identity", appId)).code).toBe("apply.uploadNotAllowed");
  });
});

describe("the answer", () => {
  it("carries no path, address or file name", async () => {
    const result = await upload(deps(), jpg());
    const text = JSON.stringify(result);
    expect(text).not.toContain("applications/");
    expect(text).not.toContain("storage.test");
    expect(Object.keys(result).sort()).toEqual(["applicationId", "contentType", "ok", "sizeBytes", "uploadId"]);
  });
});
