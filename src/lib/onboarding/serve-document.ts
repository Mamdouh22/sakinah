import { authoriseDocumentAccess, DOCUMENT_LINK_SECONDS, type DocumentAccessAccount } from "./documents-access";
import type { DocumentStorage } from "./storage";
import { isUuid } from "./uploads";

/**
 * "Serving a file" (contracts/documents-and-storage.md): the steps behind `GET /api/documents/[documentId]`, with
 * everything it needs passed in so a test needs no network. A refusal, a missing id, a replaced document the caller may
 * not see and a file that has gone all give the same answer, so ids cannot be probed. Nothing here logs.
 */
export type DocumentRecord = { storagePath: string; ownerAccountId: string; removedInVersion: number | null };

export type ServeDeps = {
  /** The signed-in account, or null for a visitor. */
  account: DocumentAccessAccount | null;
  findDocument(documentId: string): Promise<DocumentRecord | null>;
  storage: DocumentStorage;
};

const HEADERS = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } as const;

export type ServeResult = { status: 404; headers: typeof HEADERS } | { status: 302; location: string; headers: typeof HEADERS };

const NOT_FOUND: ServeResult = { status: 404, headers: HEADERS };

export async function serveDocument(deps: ServeDeps, documentId: string): Promise<ServeResult> {
  // 1. Nobody signed in: the same answer as a missing document, and nothing is looked up.
  if (!deps.account || !isUuid(documentId)) return NOT_FOUND;
  // 2 and 3. Load it and decide in the pure function. A refusal and a missing row are one answer (step 4).
  const found = await deps.findDocument(documentId.toLowerCase());
  const allowed = authoriseDocumentAccess(deps.account, found ? { ownerAccountId: found.ownerAccountId, removedInVersion: found.removedInVersion } : null);
  if (!found || !allowed) return NOT_FOUND;
  // 5 and 6. A short-lived address, reached only through this redirect.
  const location = await deps.storage.signedUrl(found.storagePath, DOCUMENT_LINK_SECONDS);
  if (!location) return NOT_FOUND;
  return { status: 302, location, headers: HEADERS };
}
