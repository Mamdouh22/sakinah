import { describe, expect, it, vi } from "vitest";
import { checkNewSlot, crossesMidnight, isProtectedState, rangesOverlap, slotEnd } from "@/lib/availability/slots";
import { cairoDay, cairoWallClockToUtc, formatTime } from "@/lib/time";
import { slotDuration, slotWindow } from "@/lib/validation";
import { readFile } from "node:fs/promises";
import { PROTECTED_SLOT_STATES } from "@/lib/availability/slots";
import { SLOT_DURATION_MAX } from "@/lib/validation/limits";

// Spies that call through: every test below runs the real rules, and one test proves slots.ts asks them (Constitution VI).
vi.mock("@/lib/validation", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/validation")>();
  return { ...real, slotWindow: vi.fn(real.slotWindow), slotDuration: vi.fn(real.slotDuration) };
});

// spec FR-002, FR-003, FR-004 (past date), FR-005, FR-017. "Now" is 12:00 Cairo on 2026-12-23 (winter, UTC+2).
const NOW = new Date("2026-12-23T10:00:00Z");
const DAY = cairoDay("2027-01-12T12:00:00Z"); // a future winter day
const TODAY = cairoDay(NOW);
const ask = (hour: number, minute: number, durationMinutes: number, day = DAY) => checkNewSlot({ day, hour, minute, durationMinutes }, NOW);

describe("a valid slot", () => {
  it("is accepted and returns its start and end as UTC instants that show the wall-clock time in Cairo", () => {
    const result = ask(10, 0, 50);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(formatTime(result.startsAt, "en")).toBe("10:00 AM");
    expect(formatTime(result.endsAt, "en")).toBe("10:50 AM");
    expect(result.startsAt).toEqual(cairoWallClockToUtc(DAY, 10, 0));
  });
});

describe("duration, FR-002 (30 to 120 minutes)", () => {
  it.each([30, 45, 120])("accepts %i minutes", (m) => expect(ask(10, 0, m).ok).toBe(true));
  it.each([0, 29, 121, 45.5, Number.NaN, -30])("refuses %s minutes", (m) => expect(ask(10, 0, m)).toEqual({ ok: false, code: "slot.duration" }));
});

describe("start time window, FR-003 (06:00 to 22:00, tested apart from the step)", () => {
  it.each([[6, 0], [12, 30], [22, 0]])("accepts %i:%i", (h, m) => expect(ask(h, m, 60).ok).toBe(true));
  it.each([[5, 45], [0, 0], [22, 15], [23, 0], [24, 0]])("refuses %i:%i as outside the window", (h, m) => expect(ask(h, m, 60)).toEqual({ ok: false, code: "slot.window" }));
});

describe("start time step, FR-003 (15-minute boundary, tested apart from the window)", () => {
  it.each([0, 15, 30, 45])("accepts minute %i", (m) => expect(ask(10, m, 60).ok).toBe(true));
  it.each([1, 10, 29, 59])("refuses minute %i as off the step", (m) => expect(ask(10, m, 60)).toEqual({ ok: false, code: "slot.step" }));
  it("reports an off-step time outside the window as outside the window", () => expect(ask(5, 10, 60)).toEqual({ ok: false, code: "slot.window" }));
});

describe("crossing midnight, FR-005", () => {
  it("rejects a slot that would end after 24:00", () => {
    expect(crossesMidnight(23, 0, 120)).toBe(true);
    expect(crossesMidnight(22, 15, 120)).toBe(true);
  });
  it("allows a slot that ends at 24:00 exactly or earlier", () => {
    expect(crossesMidnight(22, 0, 120)).toBe(false);
    expect(crossesMidnight(21, 30, 50)).toBe(false);
  });
  it("the latest slot the other rules allow (22:00, 120 minutes) is accepted: the ceiling and the maximum already keep a slot inside the day", () => {
    expect(ask(22, 0, 120).ok).toBe(true);
  });
  it("the design's 50-minute slot at 21:30 ends at 22:20 and is allowed (the window bounds the start only)", () => {
    expect(ask(21, 30, 50).ok).toBe(true);
  });
});

describe("a time in the past, FR-004", () => {
  it("refuses a day before today", () => expect(ask(10, 0, 60, cairoDay("2026-12-22T12:00:00Z"))).toEqual({ ok: false, code: "slot.past" }));
  it("refuses an earlier time today", () => expect(ask(8, 0, 60, TODAY)).toEqual({ ok: false, code: "slot.past" }));
  it("accepts a later time today", () => expect(ask(14, 0, 60, TODAY).ok).toBe(true));
  it("checks the past first, before the window", () => expect(ask(5, 0, 60, TODAY)).toEqual({ ok: false, code: "slot.past" }));
});

describe("FR-017: no minimum gap", () => {
  it("two slots that exactly abut do not overlap, one that shares a minute does", () => {
    const first = cairoWallClockToUtc(DAY, 10, 0);
    const second = cairoWallClockToUtc(DAY, 11, 0);
    expect(rangesOverlap(first, slotEnd({ startsAt: first, durationMinutes: 60 }), second, slotEnd({ startsAt: second, durationMinutes: 60 }))).toBe(false);
    expect(rangesOverlap(first, slotEnd({ startsAt: first, durationMinutes: 75 }), second, slotEnd({ startsAt: second, durationMinutes: 60 }))).toBe(true);
  });
});

describe("one source for the window and the duration (Constitution VI, analysis-report F1)", () => {
  it("asks the shared rules, and passes their answer on without re-deciding it", () => {
    vi.mocked(slotWindow).mockClear();
    vi.mocked(slotDuration).mockClear();
    expect(ask(10, 0, 60).ok).toBe(true);
    expect(slotWindow).toHaveBeenCalledWith(10, 0);
    expect(slotDuration).toHaveBeenCalledWith(60);

    // A perfectly good time that the shared rule refuses is refused: slots.ts has no window of its own.
    vi.mocked(slotWindow).mockReturnValueOnce({ ok: false, code: "slot.window" });
    expect(ask(10, 0, 60)).toEqual({ ok: false, code: "slot.window" });
    vi.mocked(slotDuration).mockReturnValueOnce({ ok: false, code: "slot.duration" });
    expect(ask(10, 0, 60)).toEqual({ ok: false, code: "slot.duration" });
  });
});

describe("protected states", () => {
  it("only held and confirmed are protected", () => {
    expect(["open", "blocked", "held", "confirmed"].map((s) => isProtectedState(s as never))).toEqual([false, false, true, true]);
  });
  it("screen, lifecycle and action callers delegate protection; SQL candidates and lookback use shared sources", async () => {
    expect(PROTECTED_SLOT_STATES.every(isProtectedState)).toBe(true);
    for (const path of ["components/availability/SlotDetailPanel.tsx", "lib/booking/lifecycle.ts", "lib/availability/slot-actions.ts"]) {
      const source = await readFile(new URL(`../../../src/${path}`, import.meta.url), "utf8");
      expect(source).toMatch(/import[^;]*isProtectedState[^;]*from/);
      expect(source).toContain("isProtectedState(");
      expect(source).not.toMatch(/state === "held" \|\| .*state === "confirmed"/);
    }
    const repository = await readFile(new URL("../../../src/lib/availability/repo.ts", import.meta.url), "utf8");
    expect(repository.match(/inArray\(availabilitySlots.state, PROTECTED_SLOT_STATES\)/g)).toHaveLength(2);
    const closures = await readFile(new URL("../../../src/lib/availability/closures.ts", import.meta.url), "utf8");
    expect(closures).toContain("SLOT_DURATION_MAX");
    expect(SLOT_DURATION_MAX).toBe(120);
  });
});
