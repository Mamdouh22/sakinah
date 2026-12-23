import { cairoDay } from "@/lib/time";
import type { Result } from "../codes";

/**
 * A part-day closure: the end is after the start, and the range stays on one Africa/Cairo calendar day (FR-010,
 * data-model.md `availability_closures`). The range is half-open, so an end at exactly midnight still belongs to the
 * day it closes.
 */
export function closureRange(startsAt: Date, endsAt: Date): Result {
  const start = startsAt.getTime();
  const end = endsAt.getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return { ok: false, code: "closure.range" };
  return cairoDay(start).key === cairoDay(end - 1).key ? { ok: true, value: cairoDay(start).key } : { ok: false, code: "closure.range" };
}
