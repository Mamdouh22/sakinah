import type { ErrorCode } from "../codes";
import { ALLOWED_DOCUMENT_TYPES, MAX_DOCUMENT_BYTES } from "../limits";

export type FileMeta = { sizeBytes: number; contentType: string };
export type FileResult = { ok: true } | { ok: false; code: ErrorCode };

/**
 * The file rules, for what is already known about a file (size, and the type found by reading it). The upload route
 * reads the real bytes with `checkFile` (src/lib/onboarding/file-check.ts) and then asks this rule for the verdict.
 */
export function validateFile(meta: FileMeta): FileResult {
  if (meta.sizeBytes <= 0) return { ok: false, code: "file.empty" };
  if (meta.sizeBytes > MAX_DOCUMENT_BYTES) return { ok: false, code: "file.tooLarge" };
  if (!(ALLOWED_DOCUMENT_TYPES as readonly string[]).includes(meta.contentType)) return { ok: false, code: "file.wrongType" };
  return { ok: true };
}
