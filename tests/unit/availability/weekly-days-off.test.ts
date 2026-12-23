import { describe, expect, it } from "vitest";
import type { SlotLike, SlotState } from "@/lib/availability/slots";
import { checkWeekdays, DEFAULT_WEEKDAYS_OFF, findProtectedOccurrences, newlyAddedWeekdays } from "@/lib/availability/weekly-days-off";
import { cairoDay, cairoWallClockToUtc } from "@/lib/time";

// spec FR-008, FR-009, FR-013; quickstart Open Technical Question 3 (name the conflicting date).
const NOW = new Date("2026-12-23T10:00:00Z");
const slotOn = (key: string, state: SlotState): SlotLike => ({ startsAt: cairoWallClockToUtc(cairoDay(`${key}T12:00:00Z`), 10, 0), durationMinutes: 60, state });
// 2027-01-12 is a Tuesday (2), 2027-01-15 a Friday (5), 2027-01-22 the next Friday.

describe("weekday set", () => {
  it("defaults to Friday and Saturday", () => expect(DEFAULT_WEEKDAYS_OFF).toEqual([5, 6]));
  it("accepts none, one or several, and stores them in order", () => {
    expect(checkWeekdays([])).toEqual({ ok: true, weekdays: [] });
    expect(checkWeekdays([6, 5])).toEqual({ ok: true, weekdays: [5, 6] });
    expect(checkWeekdays([0, 1, 2, 3, 4, 5, 6]).ok).toBe(true);
  });
  it.each([[[7]], [[-1]], [[2, 2]], [[1.5]], [[Number.NaN]]])("refuses %j", (w) => expect(checkWeekdays(w)).toEqual({ ok: false, code: "weekday.invalid" }));
  it("works out which weekdays are newly added", () => {
    expect(newlyAddedWeekdays([5, 6], [4, 5, 6])).toEqual([4]);
    expect(newlyAddedWeekdays([5, 6], [5])).toEqual([]);
    expect(newlyAddedWeekdays([], [2, 0])).toEqual([0, 2]);
  });
});

describe("adding a weekday over a booked slot, FR-009", () => {
  it("is refused when a future held or confirmed slot falls on the added weekday, naming each date once", () => {
    const slots = [slotOn("2027-01-15", "held"), slotOn("2027-01-22", "confirmed"), slotOn("2027-01-22", "held")];
    expect(findProtectedOccurrences([5], slots, NOW)).toEqual(["2027-01-15", "2027-01-22"]);
  });
  it("is accepted when the only slots on that weekday are open or blocked", () => {
    expect(findProtectedOccurrences([5], [slotOn("2027-01-15", "open"), slotOn("2027-01-22", "blocked")], NOW)).toEqual([]);
  });
  it("is accepted when the booked slot is on a different weekday", () => {
    expect(findProtectedOccurrences([5], [slotOn("2027-01-12", "confirmed")], NOW)).toEqual([]);
  });
  it("ignores a booked slot that has already started", () => {
    expect(findProtectedOccurrences([5], [slotOn("2026-12-18", "confirmed")], NOW)).toEqual([]);
  });
  it("uses the Cairo date, not the UTC date, for a slot just after Cairo midnight", () => {
    // 00:30 Cairo on Friday 2027-01-15 is still Thursday 22:30 UTC.
    const early: SlotLike = { startsAt: cairoWallClockToUtc(cairoDay("2027-01-15T12:00:00Z"), 0, 30), durationMinutes: 30, state: "held" };
    expect(findProtectedOccurrences([5], [early], NOW)).toEqual(["2027-01-15"]);
    expect(findProtectedOccurrences([4], [early], NOW)).toEqual([]);
  });
});
