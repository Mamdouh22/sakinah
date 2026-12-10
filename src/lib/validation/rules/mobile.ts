import type { Result } from "../codes";
import { normaliseMobile } from "../normalise-phone";

export function mobile(value: string): Result {
  const n = normaliseMobile(value);
  return n ? { ok: true, value: n } : { ok: false, code: "mobile.invalid" };
}
