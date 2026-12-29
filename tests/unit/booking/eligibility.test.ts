import { describe, expect, it } from "vitest";
import { cairoDay, cairoWallClockToUtc } from "@/lib/time";
import { evaluateEligibility, type EligibilityInput } from "@/lib/booking/eligibility";

const day = cairoDay("2027-01-12T12:00:00Z");
const startsAt = cairoWallClockToUtc(day, 12, 0);
const base = (): EligibilityInput => ({
  professional: { id: "pro-1", role: "professional", acceptsShortNotice: true },
  slot: { id: "slot-1", professionalId: "pro-1", startsAt, durationMinutes: 60, state: "open" },
  now: new Date(startsAt.getTime() - 20 * 60 * 60_000),
  weekdaysOff: [],
  closures: [],
  otherSlots: [],
});

describe("shared booking eligibility", () => {
  it("accepts an open visible future slot and returns the shared notice class", () => {
    expect(evaluateEligibility(base())).toEqual({ ok: true, noticeClass: "standard" });
  });

  it("reuses professional visibility, matching owner, slot state, Cairo weekday and closure rules", () => {
    expect(evaluateEligibility({ ...base(), professional: { ...base().professional, role: "applicant" } }).ok).toBe(false);
    expect(evaluateEligibility({ ...base(), slot: { ...base().slot, professionalId: "other" } }).ok).toBe(false);
    expect(evaluateEligibility({ ...base(), slot: { ...base().slot, state: "held" } }).ok).toBe(false);
    expect(evaluateEligibility({ ...base(), weekdaysOff: [day.weekday] }).ok).toBe(false);
    const closureStart = new Date(startsAt.getTime() - 15 * 60_000);
    expect(evaluateEligibility({ ...base(), closures: [{ wholeDay: false, day, startsAt: closureStart, endsAt: new Date(startsAt.getTime() + 15 * 60_000) }] }).ok).toBe(false);
  });

  it("refuses overlaps, <2h, and opted-out short notice while accepting exact 2h and 14h only when opted in", () => {
    const overlap = { ...base().slot, id: "slot-2", startsAt: new Date(startsAt.getTime() + 30 * 60_000) };
    expect(evaluateEligibility({ ...base(), otherSlots: [overlap] }).ok).toBe(false);
    expect(evaluateEligibility({ ...base(), now: new Date(startsAt.getTime() - 2 * 60 * 60_000) })).toEqual({ ok: true, noticeClass: "short_notice" });
    expect(evaluateEligibility({ ...base(), now: new Date(startsAt.getTime() - 2 * 60 * 60_000), professional: { ...base().professional, acceptsShortNotice: false } }).ok).toBe(false);
    expect(evaluateEligibility({ ...base(), now: new Date(startsAt.getTime() - 14 * 60 * 60_000) })).toEqual({ ok: true, noticeClass: "short_notice" });
  });
});
