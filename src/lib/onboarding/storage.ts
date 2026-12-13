import "server-only";
import { logError } from "@/lib/log";

/**
 * Private document storage (contracts/documents-and-storage.md). The rest of the code talks to this interface only,
 * so tests use the in-memory fake below and need no network. The Supabase implementation is at the end of this file.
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

/**
 * The real storage: the private Supabase bucket `application-documents`, reached with the server's secret key (the
 * client passed in is `adminClient()` from src/lib/auth/supabase.ts, which only server code can import). The browser
 * never holds a key or an address. A failure is logged by its error name and code only: never a path or an address.
 */
/** The part of a Supabase client this file uses, written out here so only src/lib/auth/supabase.ts imports a Supabase package (research R-01). */
export type StorageBucketApi = {
  upload(path: string, body: Buffer, options: { contentType: string; upsert: boolean }): Promise<{ error: unknown }>;
  download(path: string): Promise<{ data: { arrayBuffer(): Promise<ArrayBuffer> } | null; error: unknown }>;
  createSignedUrl(path: string, seconds: number): Promise<{ data: { signedUrl: string } | null; error: unknown }>;
  remove(paths: string[]): Promise<{ error: unknown }>;
};
export type StorageClient = { storage: { from(bucket: string): StorageBucketApi } };

export function createSupabaseDocumentStorage(client: StorageClient): DocumentStorage {
  const bucket = () => client.storage.from(DOCUMENT_BUCKET);
  return {
    async put(path, bytes, contentType) {
      // A Buffer, not a bare Uint8Array: the plain array makes Node's fetch drop the connection (found by the key check, Stage 3).
      const { error } = await bucket().upload(path, Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength), { contentType, upsert: false });
      if (error) {
        logError("storage_put_failed", error);
        return { ok: false };
      }
      return { ok: true };
    },
    async get(path) {
      const { data, error } = await bucket().download(path);
      if (error || !data) return null;
      return new Uint8Array(await data.arrayBuffer());
    },
    async signedUrl(path, seconds) {
      const { data, error } = await bucket().createSignedUrl(path, seconds);
      return error || !data ? null : data.signedUrl;
    },
    async delete(path) {
      // Removing a file that is already gone is not an error: the answer is a success with nothing removed.
      const { error } = await bucket().remove([path]);
      if (error) {
        logError("storage_delete_failed", error);
        return { ok: false };
      }
      return { ok: true };
    },
  };
}
