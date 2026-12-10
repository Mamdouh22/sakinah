import type { Result } from "../codes";

export function required(value: string): Result {
  const v = value.trim();
  return v === "" ? { ok: false, code: "required" } : { ok: true, value: v };
}
