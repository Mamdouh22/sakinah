import { describe, expect, it } from "vitest";
import { checkClosureShape, closureCandidateLookbackStart, closureCoversSlot, closureFromRow, findProtectedOverlaps, isHiddenByClosures, isSlotHidden, type ClosureInput } from "@/lib/availability/closures";
import { SLOT_DURATION_MAX } from "@/lib/validation/limits";
import type { SlotLike, SlotState } from "@/lib/availability/slots";
import { cairoDay, cairoWallClockToUtc, shiftDays } from "@/lib/time";

// spec FR-011, FR-012, FR-013, research R-02.
const DAY = cairoDay("2027-01-12T12:00:00Z");
const at = (h: number, m = 0, day = DAY) => cairoWallClockToUtc(day, h, m);
const slot = (h: number, m: number, durationMinutes: number, state: SlotState = "open", day = DAY): SlotLike => ({ startsAt: at(h, m, day), durationMinutes, state });
const wholeDay = (day = DAY): ClosureInput => ({ wholeDay: true, day });
const range = (h1: number, h2: number, day = DAY): ClosureInput => ({ wholeDay: false, day, startsAt: at(h1, 0, day), endsAt: at(h2, 0, day) });

describe("closure shape", () => {
  it("accepts a whole day and a part-day range on its own day", () => {
    expect(checkClosureShape(wholeDay())).toEqual({ ok: true });
    expect(checkClosureShape(range(9, 12))).toEqual({ ok: true });
  });
  it("accepts a range that ends at midnight exactly", () => {
    expect(checkClosureShape({ wholeDay: false, day: DAY, startsAt: at(18), endsAt: cairoWallClockToUtc(shiftDays(DAY, 1), 0, 0) })).toEqual({ ok: true });
  });
  it.each([
    ["the end equals the start", range(9, 9)],
    ["the end is before the start", range(12, 9)],
    ["the range crosses into the next day", { wholeDay: false, day: DAY, startsAt: at(20), endsAt: at(2, 0, shiftDays(DAY, 1)) } as ClosureInput],
    ["the range is on a different day than the one it is anchored to", range(9, 12, shiftDays(DAY, 1)) && ({ wholeDay: false, day: DAY, startsAt: at(9, 0, shiftDays(DAY, 1)), endsAt: at(12, 0, shiftDays(DAY, 1)) } as ClosureInput)],
  ])("refuses a range when %s", (_why, input) => expect(checkClosureShape(input)).toEqual({ ok: false, code: "closure.range" }));
});

describe("a closure over a booked slot, FR-011", () => {
  const held = slot(10, 0, 60, "held");
  const confirmed = slot(14, 0, 60, "confirmed");

  it("includes the exact shared maximum-duration lookback boundary for SQL candidates", () => {
    const from = new Date("2027-01-12T10:00:00Z");
    const start = closureCandidateLookbackStart(from);
    expect(from.getTime() - start.getTime()).toBe(SLOT_DURATION_MAX * 60_000);
    expect(from.getTime() - start.getTime()).toBe(120 * 60_000);
  });

  it("finds a held and a confirmed slot inside a whole-day closure", () => {
    expect(findProtectedOverlaps(wholeDay(), [held, confirmed, slot(16, 0, 60, "open")])).toEqual([held, confirmed]);
  });
  it("finds a slot that is only partly inside a part-day closure", () => {
    expect(findProtectedOverlaps(range(10, 11), [slot(9, 30, 60, "held")])).toHaveLength(1);
  });
  it("finds nothing when the closure only covers open and blocked slots", () => {
    expect(findProtectedOverlaps(wholeDay(), [slot(10, 0, 60, "open"), slot(12, 0, 60, "blocked")])).toEqual([]);
  });
  it("finds nothing when a booked slot is on another day or only touches the closure's edge", () => {
    expect(findProtectedOverlaps(wholeDay(), [slot(10, 0, 60, "held", shiftDays(DAY, 1)), slot(10, 0, 60, "confirmed", shiftDays(DAY, -1))])).toEqual([]);
    expect(findProtectedOverlaps(range(9, 10), [slot(10, 0, 60, "held")])).toEqual([]);
    expect(findProtectedOverlaps(range(11, 12), [slot(10, 0, 60, "held")])).toEqual([]);
  });
  it("never changes the slots it is given (FR-013)", () => {
    const frozen = Object.freeze([Object.freeze({ ...held })]);
    expect(() => findProtectedOverlaps(wholeDay(), frozen)).not.toThrow();
    expect(frozen[0]).toEqual(held);
  });
});

describe("hiding is worked out when read, never written to the slot (research R-02, FR-012)", () => {
  const open = Object.freeze(slot(10, 0, 60, "open"));
  const copy = { ...open };

  it("hides a slot inside a closure and shows it again once the closure is gone, with the slot unchanged", () => {
    expect(isHiddenByClosures(open, [wholeDay()])).toBe(true);
    expect(isHiddenByClosures(open, [])).toBe(false);
    expect(open).toEqual(copy);
  });
  it("keeps a slot hidden while one of two closures over the same date remains", () => {
    const both = [wholeDay(), range(9, 12)];
    expect(isHiddenByClosures(open, both)).toBe(true);
    expect(isHiddenByClosures(open, both.slice(1))).toBe(true);
    expect(isHiddenByClosures(open, both.slice(0, 1))).toBe(true);
    expect(isHiddenByClosures(open, [])).toBe(false);
  });
  it("does not hide a slot outside the closure", () => {
    expect(isHiddenByClosures(open, [range(12, 14)])).toBe(false);
    expect(closureCoversSlot(wholeDay(shiftDays(DAY, 1)), open)).toBe(false);
  });
});

describe("closureFromRow", () => {
  it("turns a stored whole-day row and a stored part-day row into rule input, and a broken row into null", () => {
    expect(closureFromRow({ cairoDate: DAY.key, wholeDay: true, startsAt: null, endsAt: null })).toEqual(wholeDay());
    expect(closureFromRow({ cairoDate: DAY.key, wholeDay: false, startsAt: at(9), endsAt: at(12) })).toEqual(range(9, 12));
    expect(closureFromRow({ cairoDate: DAY.key, wholeDay: false, startsAt: null, endsAt: null })).toBeNull();
  });
});

describe("isSlotHidden (FR-012: read-time only, open slots only)", () => {
  const TUESDAY = DAY.weekday;
  it("hides an open slot on a weekly day off or inside a closure, and not otherwise", () => {
    expect(isSlotHidden(slot(9, 0, 60), [], [])).toBe(false);
    expect(isSlotHidden(slot(9, 0, 60), [TUESDAY], [])).toBe(true);
    expect(isSlotHidden(slot(9, 0, 60), [0, 5, 6], [])).toBe(false);
    expect(isSlotHidden(slot(9, 0, 60), [], [wholeDay()])).toBe(true);
    expect(isSlotHidden(slot(9, 0, 60), [], [range(9, 10)])).toBe(true);
    expect(isSlotHidden(slot(9, 0, 60), [], [range(10, 12)])).toBe(false); // abuts: not covered
  });
  it("never hides a blocked, held or confirmed slot, whatever covers it", () => {
    for (const state of ["blocked", "held", "confirmed"] as const) expect(isSlotHidden(slot(9, 0, 60, state), [TUESDAY], [wholeDay()])).toBe(false);
  });
  it("stays hidden while any one of two covering closures remains", () => {
    const both = [wholeDay(), range(8, 10)];
    expect(isSlotHidden(slot(9, 0, 60), [], both)).toBe(true);
    expect(isSlotHidden(slot(9, 0, 60), [], both.slice(1))).toBe(true);
    expect(isSlotHidden(slot(9, 0, 60), [], [])).toBe(false);
  });
});
