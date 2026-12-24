import { describe, expect, it } from "vitest";
import { closureDate, closureRange, closureReason, slotDuration, slotWindow, weekdaySet } from "@/lib/validation";
import { cairoDay, cairoWallClockToUtc } from "@/lib/time";

// The four availability rules (slice 004; spec FR-002, FR-003, FR-008, FR-010). Each returns a code that has a message in both languages (messages.test.ts).
const DAY = cairoDay("2027-01-12T12:00:00Z");

describe("slotWindow", () => {
  it("accepts 06:00 to 22:00 on the quarter hour", () => {
    expect(slotWindow(6, 0)).toEqual({ ok: true, value: "360" });
    expect(slotWindow(22, 0)).toEqual({ ok: true, value: "1320" });
  });
  it("names the window or the step, the window first", () => {
    expect(slotWindow(5, 45)).toEqual({ ok: false, code: "slot.window" });
    expect(slotWindow(22, 15)).toEqual({ ok: false, code: "slot.window" });
    expect(slotWindow(10, 5)).toEqual({ ok: false, code: "slot.step" });
    expect(slotWindow(5, 5)).toEqual({ ok: false, code: "slot.window" });
  });
  it("refuses a time that is not a time", () => {
    expect(slotWindow(10.5, 0).ok).toBe(false);
    expect(slotWindow(Number.NaN, 0).ok).toBe(false);
    expect(slotWindow(10, 60).ok).toBe(false);
  });
});

describe("slotDuration", () => {
  it("accepts 30 to 120 whole minutes", () => {
    expect(slotDuration(30)).toEqual({ ok: true, value: "30" });
    expect(slotDuration(120)).toEqual({ ok: true, value: "120" });
  });
  it.each([29, 121, 60.5, Number.NaN])("refuses %s", (m) => expect(slotDuration(m)).toEqual({ ok: false, code: "slot.duration" }));
});

describe("closureRange", () => {
  const at = (h: number) => cairoWallClockToUtc(DAY, h, 0);
  it("accepts an end after the start on the same Cairo day, and returns that day", () => expect(closureRange(at(9), at(12))).toEqual({ ok: true, value: DAY.key }));
  it("refuses an equal, earlier or invalid end, and a range across midnight", () => {
    expect(closureRange(at(9), at(9))).toEqual({ ok: false, code: "closure.range" });
    expect(closureRange(at(12), at(9))).toEqual({ ok: false, code: "closure.range" });
    expect(closureRange(at(20), new Date(at(20).getTime() + 6 * 3600_000))).toEqual({ ok: false, code: "closure.range" });
    expect(closureRange(at(9), new Date(Number.NaN)).ok).toBe(false);
  });
});

describe("weekdaySet", () => {
  it("accepts 0 to 6 once each, sorted, and the empty set", () => {
    expect(weekdaySet([6, 5])).toEqual({ ok: true, value: "5,6" });
    expect(weekdaySet([])).toEqual({ ok: true, value: "" });
  });
  it.each([[[7]], [[-1]], [[3, 3]], [[0.5]]])("refuses %j", (w) => expect(weekdaySet(w)).toEqual({ ok: false, code: "weekday.invalid" }));
});

describe("closureReason", () => {
  it("accepts an empty reason (it is optional) and trims what is written", () => {
    expect(closureReason("")).toEqual({ ok: true, value: "" });
    expect(closureReason("   ")).toEqual({ ok: true, value: "" });
    expect(closureReason("  Family trip ")).toEqual({ ok: true, value: "Family trip" });
  });
  it("accepts 200 characters and refuses 201, counting characters not bytes", () => {
    expect(closureReason("x".repeat(200)).ok).toBe(true);
    expect(closureReason("س".repeat(200)).ok).toBe(true);
    expect(closureReason("x".repeat(201))).toEqual({ ok: false, code: "closure.reason" });
  });
});

describe("closureDate", () => {
  it("accepts today and any later day, and refuses an earlier one, by calendar day", () => {
    expect(closureDate("2026-12-20", "2026-12-20")).toEqual({ ok: true, value: "2026-12-20" });
    expect(closureDate("2027-01-01", "2026-12-20").ok).toBe(true);
    expect(closureDate("2026-12-19", "2026-12-20")).toEqual({ ok: false, code: "closure.past" });
    expect(closureDate("2025-12-31", "2026-01-01")).toEqual({ ok: false, code: "closure.past" });
  });
});
