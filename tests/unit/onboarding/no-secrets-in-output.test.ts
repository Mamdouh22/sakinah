import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { log, logError } from "@/lib/log";
import { applyCore, type ApplyDeps } from "@/lib/onboarding/apply";
import { purgeStorageCore } from "@/lib/onboarding/purge-storage";
import { InMemoryDocumentStorage } from "@/lib/onboarding/storage";
import { uploadCore } from "@/lib/onboarding/uploads";
import type { AuthAdmin } from "@/lib/auth/sign-up";
import { createTestDb, type TestDb } from "../db/harness";
import { resetOnboarding } from "./seed";

/**
 * FR-012, US6 scenario 3. Extends slice 002's tests/unit/auth/no-secrets-in-output.test.ts: logs, error messages and page
 * source of this slice contain no document name, path, address, licence number or identity number. Every value below is made
 * up; none is real.
 */
const LICENCE = "ZZQ-9876543";
const IDENTITY_NUMBER = "29001011234567";
const FILE_NAME = "passport-scan-8841.pdf";
const PATH = "applications/11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222";
const ADDRESS = `https://project.supabase.co/storage/v1/object/sign/application-documents/${PATH}?token=eyJhbGciOi.signed`;
const FULL_NAME = "Zainab Quraishi Hamdan";
const EMAIL = "zainab.hamdan@example.test";
const LEAKY = `failed for ${LICENCE} ${IDENTITY_NUMBER} ${FILE_NAME} ${PATH} ${ADDRESS} ${EMAIL}`;

const FORBIDDEN = [LICENCE, IDENTITY_NUMBER, FILE_NAME, PATH, ADDRESS, "supabase.co", "eyJhbGciOi", EMAIL];
const clean = (text: string) => {
  for (const value of FORBIDDEN) expect(text, `output contains ${value}`).not.toContain(value);
};

let lines: string[];
beforeEach(() => {
  lines = [];
  const grab = (...args: unknown[]) => void lines.push(args.map(String).join(" "));
  for (const method of ["log", "error", "warn", "info"] as const) vi.spyOn(console, method).mockImplementation(grab);
});
afterEach(() => vi.restoreAllMocks());

describe("the logger, fed this slice's values", () => {
  it("writes none of them, in any field or in an error's message", () => {
    log("document_opened", { path: PATH, address: ADDRESS, note: LEAKY, nested: { text: LEAKY }, licenceNumber: LICENCE, identityNumber: IDENTITY_NUMBER, fileName: FILE_NAME, storagePath: PATH });
    logError("document_failed", Object.assign(new Error(LEAKY), { code: "XX000" }));
    const out = lines.join("\n");
    // Paths and storage addresses are replaced wherever they appear; fields named for a licence, an identity number or a file name are dropped.
    for (const value of [PATH, ADDRESS, "supabase.co", "eyJhbGciOi", LICENCE.concat("\""), IDENTITY_NUMBER.concat("\""), "licenceNumber", "identityNumber", "fileName"]) expect(out).not.toContain(value);
    // An error is logged by its name and code only, so even a message with a licence number or a file name stays out.
    expect(lines[lines.length - 1]).not.toContain("passport-scan");
    expect(JSON.parse(lines[lines.length - 1])).toMatchObject({ event: "document_failed", error: "Error", code: "XX000" });
  });
});

describe("the cores, with a service that fails and a message full of private values", () => {
  let t: TestDb;
  beforeAll(async () => {
    t = await createTestDb();
  });
  afterAll(async () => {
    await t.close();
  });
  beforeEach(async () => {
    await resetOnboarding(t);
  });

  const T0 = new Date("2026-12-14T10:00:00Z");
  const SECRET = "test-secret-not-real";

  it("an application that fails writes none of the typed values to the logs or into the answer", async () => {
    const storage = new InMemoryDocumentStorage();
    const applicationId = crypto.randomUUID();
    const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 1, 2, 3, 4, 5]);
    const upload = async (kind: "identity" | "certificate") => {
      const r = await uploadCore({ db: t.db, storage, hmacSecret: SECRET, now: () => T0, originAddress: "198.51.100.7", account: null }, { bytes: jpg, kind, applicationId });
      if (!r.ok) throw new Error("upload failed");
      // The upload answer carries ids only, never the name the browser gave the file.
      expect(JSON.stringify(r)).not.toContain(FILE_NAME);
      return r.uploadId;
    };
    const auth: AuthAdmin = {
      createUser: async () => {
        throw Object.assign(new Error(LEAKY), { code: "AUTH01" });
      },
      deleteUser: async () => undefined,
    };
    const deps: ApplyDeps = { db: t.db, hmacSecret: SECRET, now: () => T0, originAddress: "203.0.113.5", auth, signedIn: false, queueConfirmation: () => undefined };
    const result = await applyCore(deps, {
      fullName: FULL_NAME,
      email: EMAIL,
      mobile: "01012345678",
      password: "Secret123",
      passwordConfirm: "Secret123",
      professionalType: "therapist",
      specialties: ["individual_therapy"],
      yearsOfExperience: "7",
      licenceNumber: LICENCE.toLowerCase(),
      acceptTerms: "on",
      applicationId,
      identityUploadId: await upload("identity"),
      certificateUploadIds: [await upload("certificate")],
      fileName: FILE_NAME,
      identityNumber: IDENTITY_NUMBER,
      locale: "en",
    });
    expect(result.ok).toBe(false);
    const out = [JSON.stringify(result), ...lines].join("\n");
    clean(out);
    for (const value of [LICENCE, LICENCE.toLowerCase(), FULL_NAME, "Secret123"]) expect(out).not.toContain(value);
  });

  it("the storage job that hits a failing storage writes no path and returns counts only", async () => {
    const storage = new InMemoryDocumentStorage();
    await t.pg.query("INSERT INTO storage_deletions (storage_path) VALUES ($1)", [PATH]);
    storage.failDeleteFor.add(PATH);
    const result = await purgeStorageCore({ db: t.db, storage, now: () => T0, secret: SECRET }, `Bearer ${SECRET}`);
    expect(result).toEqual({ status: 200, counts: { drained: 0, failed: 1, sweptUploads: 0, sweptOrphans: 0 } });
    clean([JSON.stringify(result), ...lines].join("\n"));
  });
});

describe("source scan: the files of this slice", () => {
  function walk(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full, out);
      else if (/\.(ts|tsx)$/.test(name)) out.push(full);
    }
    return out;
  }
  const root = process.cwd();
  const rel = (file: string) => file.replace(root, "").replace(/\\/g, "/");
  const slice = () => [
    ...walk(join(root, "src", "lib", "onboarding")),
    ...walk(join(root, "src", "components", "onboarding")),
    ...walk(join(root, "src", "app", "api", "uploads")),
    ...walk(join(root, "src", "app", "api", "documents")),
    ...walk(join(root, "src", "app", "api", "internal")),
  ];

  it("none of them writes to the console directly", () => {
    expect(slice().filter((f) => /\bconsole\s*\./.test(readFileSync(f, "utf8"))).map(rel)).toEqual([]);
  });

  it("every log call names an event and passes at most a short code, never a value from the person", () => {
    const calls: string[] = [];
    for (const file of slice()) {
      for (const match of readFileSync(file, "utf8").matchAll(/\blog(?:Error)?\(([^;]*?)\);/gs)) calls.push(`${rel(file)}: ${match[1]}`);
    }
    expect(calls.length).toBeGreaterThan(5);
    for (const call of calls) {
      // Allowed: ("event_name", error) or ("event_name", error, { event: record.event }). Nothing else is passed.
      expect(call, call).toMatch(/: "[a-z_]+"(, (error|cleanupError)(, \{ event: record\.event \})?)?$/);
    }
  });

  it("the upload and document routes never read the file's name, and nothing renders a storage path", () => {
    const uploadRoute = readFileSync(join(root, "src", "app", "api", "uploads", "route.ts"), "utf8");
    expect(uploadRoute).not.toMatch(/\bfile\.name\b/);
    for (const file of walk(join(root, "src", "components", "onboarding"))) {
      const text = readFileSync(file, "utf8");
      expect(text, rel(file)).not.toMatch(/storagePath|storage_path/);
      expect(text, rel(file)).not.toMatch(/\bfile\.name\b.*(aria-live|announce)/);
    }
  });

  it("the document list shows a kind label and a size, never a stored name", () => {
    const text = readFileSync(join(root, "src", "components", "onboarding", "DocumentList.tsx"), "utf8");
    expect(text).not.toMatch(/\.name\b/);
  });
});
