/**
 * Private document storage (contracts/documents-and-storage.md). The rest of the code talks to this interface only,
 * so tests use the in-memory fake below and need no network. The Supabase implementation is added in Stage 3 (T043).
 *
 * Paths are `applications/<applicationId>/<documentId>`: random ids we mint, never a file name or a person's name.
 * Nothing here logs a path or an address.
 */
export const DOCUMENT_BUCKET = "application-documents";

export type StorageResult = { ok: true } | { ok: false };

export interface DocumentStorage {
  /** Stores the bytes at `path`. Never overwrites a file that is already there. */
  put(path: string, bytes: Uint8Array, contentType: string): Promise<StorageResult>;
  /** The bytes at `path`, or null when there is no such file. */
  get(path: string): Promise<Uint8Array | null>;
  /** A link that works for `seconds` seconds, or null when there is no such file. */
  signedUrl(path: string, seconds: number): Promise<string | null>;
  /** Removes the file. A file that is already gone counts as removed. */
  delete(path: string): Promise<StorageResult>;
}

export function documentPath(applicationId: string, documentId: string): string {
  return `applications/${applicationId}/${documentId}`;
}

/** An in-memory storage for tests. `failDeleteFor` makes `delete` fail for the listed paths. */
export class InMemoryDocumentStorage implements DocumentStorage {
  readonly files = new Map<string, { bytes: Uint8Array; contentType: string }>();
  readonly failDeleteFor = new Set<string>();
  readonly links: Array<{ path: string; seconds: number }> = [];

  async put(path: string, bytes: Uint8Array, contentType: string): Promise<StorageResult> {
    if (this.files.has(path)) return { ok: false };
    this.files.set(path, { bytes, contentType });
    return { ok: true };
  }

  async get(path: string): Promise<Uint8Array | null> {
    return this.files.get(path)?.bytes ?? null;
  }

  async signedUrl(path: string, seconds: number): Promise<string | null> {
    if (!this.files.has(path)) return null;
    this.links.push({ path, seconds });
    return `https://storage.test/signed/${encodeURIComponent(path)}?expires=${seconds}`;
  }

  async delete(path: string): Promise<StorageResult> {
    if (this.failDeleteFor.has(path)) return { ok: false };
    this.files.delete(path);
    return { ok: true };
  }
}
