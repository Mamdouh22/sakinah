import { describe, expect, it } from "vitest";
import { DOCUMENT_LINK_SECONDS } from "@/lib/onboarding/documents-access";
import { serveDocument, type DocumentRecord, type ServeDeps } from "@/lib/onboarding/serve-document";
import { InMemoryDocumentStorage } from "@/lib/onboarding/storage";
import { log, logError } from "@/lib/log";
import { vi } from "vitest";

/** GET /api/documents/[documentId] (contracts/documents-and-storage.md "Serving a file"), with the fake storage. */
const OWNER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const DOC = "33333333-3333-4333-8333-333333333333";
const PATH = "applications/44444444-4444-4444-8444-444444444444/33333333-3333-4333-8333-333333333333";

const record = (over: Partial<DocumentRecord> = {}): DocumentRecord => ({ storagePath: PATH, ownerAccountId: OWNER, removedInVersion: null, ...over });

async function serve(account: ServeDeps["account"], found: DocumentRecord | null = record(), storage = new InMemoryDocumentStorage(), id = DOC) {
  await storage.put(PATH, Uint8Array.from([0xff, 0xd8, 0xff]), "image/jpeg");
  const result = await serveDocument({ account, findDocument: async () => found, storage }, id);
  return { result, storage };
}

describe("the owner", () => {
  it.each(["applicant", "rejected"] as const)("a %s owner gets a 302 to a 60-second address with no-store and no-referrer", async (role) => {
    const { result, storage } = await serve({ id: OWNER, role });
    expect(result.status).toBe(302);
    if (result.status !== 302) return;
    expect(result.location).toContain("https://storage.test/signed/");
    expect(result.headers["Cache-Control"]).toBe("no-store");
    expect(result.headers["Referrer-Policy"]).toBe("no-referrer");
    expect(storage.links).toEqual([{ path: PATH, seconds: 60 }]);
  });

  it("the link life is the one constant", async () => {
    expect(DOCUMENT_LINK_SECONDS).toBe(60);
    const { storage } = await serve({ id: OWNER, role: "applicant" });
    expect(storage.links[0].seconds).toBe(DOCUMENT_LINK_SECONDS);
  });

  it("a replaced document is not offered to its owner", async () => {
    const { result } = await serve({ id: OWNER, role: "applicant" }, record({ removedInVersion: 2 }));
    expect(result.status).toBe(404);
  });

  it("the admin may open a replaced document too", async () => {
    const { result } = await serve({ id: OTHER, role: "admin" }, record({ removedInVersion: 2 }));
    expect(result.status).toBe(302);
  });
});

describe("the admin (Stage 5)", () => {
  it("may open a current document of someone else's application: 302, a 60-second address, no-store and no-referrer", async () => {
    const { result, storage } = await serve({ id: OTHER, role: "admin" });
    expect(result.status).toBe(302);
    if (result.status !== 302) return;
    expect(result.location).toContain("https://storage.test/signed/");
    expect(result.headers["Cache-Control"]).toBe("no-store");
    expect(result.headers["Referrer-Policy"]).toBe("no-referrer");
    expect(storage.links).toEqual([{ path: PATH, seconds: DOCUMENT_LINK_SECONDS }]);
  });

  it("may open a replaced document (the review history)", async () => {
    const { result } = await serve({ id: OTHER, role: "admin" }, record({ removedInVersion: 3 }));
    expect(result.status).toBe(302);
  });

  it("gets the same 404 as a missing id when the document is gone", async () => {
    const missing = await serveDocument({ account: { id: OTHER, role: "admin" }, findDocument: async () => null, storage: new InMemoryDocumentStorage() }, DOC);
    expect(missing.status).toBe(404);
  });

  it.each([
    ["a client", { id: OTHER, role: "client" as const }],
    ["an applicant who does not own it", { id: OTHER, role: "applicant" as const }],
    ["a rejected account that does not own it", { id: OTHER, role: "rejected" as const }],
    ["a professional", { id: OTHER, role: "professional" as const }],
    ["a signed-out visitor", null],
  ])("refuses %s with the 404 of a missing id, even for a replaced document", async (_name, account) => {
    const missing = (await serve({ id: OWNER, role: "applicant" }, null)).result;
    for (const removedInVersion of [null, 2]) {
      const { result, storage } = await serve(account, record({ removedInVersion }));
      expect(result).toEqual(missing);
      expect(storage.links).toEqual([]);
    }
  });
});

describe("everyone else gets the same 404 as a missing id", () => {
  const missing = async () => (await serve({ id: OWNER, role: "applicant" }, null)).result;

  it.each([
    ["a visitor", null],
    ["a client", { id: OWNER, role: "client" as const }],
    ["another applicant", { id: OTHER, role: "applicant" as const }],
    ["another rejected account", { id: OTHER, role: "rejected" as const }],
    ["a professional", { id: OWNER, role: "professional" as const }],
  ])("%s", async (_name, account) => {
    const { result, storage } = await serve(account);
    expect(result).toEqual(await missing());
    expect(result.status).toBe(404);
    expect(storage.links).toEqual([]);
  });

  it("a malformed id is the same 404 and nothing is looked up", async () => {
    const find = vi.fn(async () => record());
    const result = await serveDocument({ account: { id: OWNER, role: "applicant" }, findDocument: find, storage: new InMemoryDocumentStorage() }, "not-a-uuid");
    expect(result).toEqual(await missing());
    expect(find).not.toHaveBeenCalled();
  });

  it("a stored row whose file is gone is also the same 404", async () => {
    const storage = new InMemoryDocumentStorage();
    const result = await serveDocument({ account: { id: OWNER, role: "applicant" }, findDocument: async () => record(), storage }, DOC);
    expect(result).toEqual(await missing());
  });

  it("a 404 carries no-store too", async () => {
    expect((await missing()).headers["Cache-Control"]).toBe("no-store");
  });
});

describe("the logger redacts document paths and addresses (FR-012)", () => {
  it("is fed a path and an address and writes neither", () => {
    const lines: string[] = [];
    const spy = vi.spyOn(console, "log").mockImplementation((line: string) => void lines.push(line));
    const errSpy = vi.spyOn(console, "error").mockImplementation((line: string) => void lines.push(line));
    try {
      const address = `https://project.supabase.co/storage/v1/object/sign/application-documents/${PATH}?token=eyJhbGciOi.signed`;
      log("document_opened", { documentId: DOC, path: PATH, note: `redirect to ${address}`, address });
      logError("document_failed", new Error(`failed for ${PATH}`), { path: PATH, detail: PATH });
    } finally {
      spy.mockRestore();
      errSpy.mockRestore();
    }
    const out = lines.join("\n");
    expect(out).not.toContain(PATH);
    expect(out).not.toContain("33333333-3333-4333-8333-333333333333");
    expect(out).not.toContain("supabase.co");
    expect(out).not.toContain("eyJhbGciOi");
    expect(out).toContain("[REDACTED]");
  });
});
