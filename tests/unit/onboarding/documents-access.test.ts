import { describe, expect, it } from "vitest";
import { DOCUMENT_LINK_SECONDS, authoriseDocumentAccess, type DocumentAccessAccount, type DocumentAccessTarget } from "@/lib/onboarding/documents-access";

// FR-011, FR-012, contracts/documents-and-storage.md "Serving a file".
const OWNER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const current: DocumentAccessTarget = { ownerAccountId: OWNER, removedInVersion: null };
const replaced: DocumentAccessTarget = { ownerAccountId: OWNER, removedInVersion: 2 };
const as = (role: DocumentAccessAccount["role"], id = OTHER): DocumentAccessAccount => ({ id, role });

describe("authoriseDocumentAccess", () => {
  it("the link lives 60 seconds", () => {
    expect(DOCUMENT_LINK_SECONDS).toBe(60);
  });

  it("lets the admin open current and replaced documents", () => {
    expect(authoriseDocumentAccess(as("admin"), current)).toBe(true);
    expect(authoriseDocumentAccess(as("admin"), replaced)).toBe(true);
  });

  it.each(["applicant", "rejected"] as const)("lets the owner (%s) open their own current document only", (role) => {
    expect(authoriseDocumentAccess(as(role, OWNER), current)).toBe(true);
    expect(authoriseDocumentAccess(as(role, OWNER), replaced)).toBe(false);
  });

  it.each(["applicant", "rejected"] as const)("refuses another %s", (role) => {
    expect(authoriseDocumentAccess(as(role, OTHER), current)).toBe(false);
  });

  it("refuses a client, a professional and a signed-out visitor, even for the owner's id", () => {
    expect(authoriseDocumentAccess(as("client", OWNER), current)).toBe(false);
    expect(authoriseDocumentAccess(as("professional", OWNER), current)).toBe(false);
    expect(authoriseDocumentAccess(as("professional"), current)).toBe(false);
    expect(authoriseDocumentAccess(null, current)).toBe(false);
  });

  it("gives the same answer for a document that does not exist as for one that is refused", () => {
    const refused = authoriseDocumentAccess(as("client"), current);
    expect(authoriseDocumentAccess(as("admin"), null)).toBe(refused);
    expect(authoriseDocumentAccess(null, null)).toBe(refused);
  });
});
