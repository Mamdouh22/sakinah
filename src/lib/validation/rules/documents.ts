import type { Result } from "../codes";
import { CERTIFICATES_MAX } from "../limits";

const count = (value: string): number => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : 0);

/** Takes the number of identity documents attached. Exactly one. */
export function identityDocument(value: string): Result {
  const n = count(value);
  if (n < 1) return { ok: false, code: "file.required" };
  if (n > 1) return { ok: false, code: "file.identityTooMany" };
  return { ok: true, value: "1" };
}

/** Takes the number of certificates attached. Up to five; none is fine. */
export function certificates(value: string): Result {
  const n = count(value);
  return n > CERTIFICATES_MAX ? { ok: false, code: "certificates.tooMany" } : { ok: true, value: String(n) };
}
