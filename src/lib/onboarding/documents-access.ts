/**
 * Who may open a stored document (FR-011, FR-012, contracts/documents-and-storage.md "Serving a file"). Pure.
 * A refusal and a missing document give the same answer, so a caller cannot probe ids.
 */
export const DOCUMENT_LINK_SECONDS = 60;

export type DocumentAccessAccount = { id: string; role: "client" | "applicant" | "rejected" | "professional" | "admin" };

export type DocumentAccessTarget = {
  /** The account that owns the application the document belongs to. */
  ownerAccountId: string;
  /** Set when a later version replaced the document. Replaced documents are for the admin's history only. */
  removedInVersion: number | null;
};

export function authoriseDocumentAccess(account: DocumentAccessAccount | null, document: DocumentAccessTarget | null): boolean {
  if (!account || !document) return false;
  if (account.role === "admin") return true;
  if (account.role === "applicant" || account.role === "rejected") {
    return document.ownerAccountId === account.id && document.removedInVersion === null;
  }
  return false;
}
