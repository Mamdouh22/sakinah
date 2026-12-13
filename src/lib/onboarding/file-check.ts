import { ALLOWED_DOCUMENT_TYPES, MAX_DOCUMENT_BYTES, type DocumentContentType } from "@/lib/validation/limits";

/**
 * Looks at the real bytes of a file (contracts/documents-and-storage.md "File checks", research R-10). The file name
 * and the type the browser claims are never used. About 40 lines of our own code; no package.
 *
 * Cites data-model.md `application_documents.content_type` and `application_documents.size_bytes`.
 */
export { MAX_DOCUMENT_BYTES };

export type FileCheckCode = "file.empty" | "file.tooLarge" | "file.wrongType" | "file.unreadable";
export type FileCheckResult = { ok: true; contentType: DocumentContentType; sizeBytes: number } | { ok: false; code: FileCheckCode };

const JPG = [0xff, 0xd8, 0xff];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

const startsWith = (bytes: Uint8Array, magic: number[]) => bytes.length >= magic.length && magic.every((b, i) => bytes[i] === b);

function sniff(bytes: Uint8Array): DocumentContentType | null {
  if (startsWith(bytes, JPG)) return "image/jpeg";
  if (startsWith(bytes, PNG)) return "image/png";
  if (startsWith(bytes, PDF)) return "application/pdf";
  return null;
}

/** A PDF is unreadable when it is encrypted or has no page object. A text scan: it can miss a rare construction. */
function pdfReadable(bytes: Uint8Array): boolean {
  const text = new TextDecoder("latin1").decode(bytes);
  if (/\/Encrypt\b/.test(text)) return false;
  return /\/Type\s*\/Page(?![A-Za-z])/.test(text);
}

export function checkFile(bytes: Uint8Array): FileCheckResult {
  if (bytes.length === 0) return { ok: false, code: "file.empty" };
  if (bytes.length > MAX_DOCUMENT_BYTES) return { ok: false, code: "file.tooLarge" };
  const contentType = sniff(bytes);
  if (!contentType || !ALLOWED_DOCUMENT_TYPES.includes(contentType)) return { ok: false, code: "file.wrongType" };
  if (contentType === "application/pdf" && !pdfReadable(bytes)) return { ok: false, code: "file.unreadable" };
  return { ok: true, contentType, sizeBytes: bytes.length };
}
