import { describe, expect, it } from "vitest";
import { closureBand, slotRows } from "@/components/availability/model";
import { cairoDay, cairoWallClockToUtc } from "@/lib/time";

// B-04: the grey band of a part-day closure is sized from Cairo wall-clock minutes, never from elapsed time.
// Thu 2026-10-29 is the last Thursday of October: Egypt's clocks go back at 24:00, so that day has 25 hours.
const band = (dayKey: string, from: [number, number], to: [number, number]) => {
  const day = cairoDay(`${dayKey}T12:00:00Z`);
  return closureBand(cairoWallClockToUtc(day, from[0], from[1]).toISOString(), cairoWallClockToUtc(day, to[0], to[1]).toISOString());
};

describe("closureBand", () => {
  it("fall-back day 2026-10-29: 22:00 to 24:00 is 4 half-hour rows (it is 3 real hours, 6 rows by elapsed time)", () => {
    const day = cairoDay("2026-10-29T12:00:00Z");
    const start = cairoWallClockToUtc(day, 22, 0);
    const end = cairoWallClockToUtc(day, 24, 0);
    expect((end.getTime() - start.getTime()) / 1_800_000).toBe(6); // the real elapsed time: what the old code drew
    expect(band("2026-10-29", [22, 0], [24, 0])).toEqual({ top: 32, rows: 4 });
  });

  it("fall-back day: 23:00 to 24:00 is 2 rows and 20:00 to 23:30 is 7 rows", () => {
    expect(band("2026-10-29", [23, 0], [24, 0])).toEqual({ top: 34, rows: 2 });
    expect(band("2026-10-29", [20, 0], [23, 30])).toEqual({ top: 28, rows: 7 });
  });

  it("fall-back day: a closure that ends before the repeated hour was already right", () => {
    expect(band("2026-10-29", [9, 0], [11, 30])).toEqual({ top: 6, rows: 5 });
  });

  it("an ordinary day gives the same result", () => {
    expect(band("2027-01-12", [22, 0], [24, 0])).toEqual({ top: 32, rows: 4 });
    expect(band("2027-01-12", [6, 0], [7, 0])).toEqual({ top: 0, rows: 2 });
  });

  it("spring-forward day 2027-04-30 (clocks jump 00:00 to 01:00): bands inside the grid are unaffected", () => {
    expect(band("2027-04-30", [22, 0], [24, 0])).toEqual({ top: 32, rows: 4 });
    expect(band("2027-04-30", [8, 0], [9, 30])).toEqual({ top: 4, rows: 3 });
  });

  it("matches how slotRows sizes an ordinary slot on the fall-back day", () => {
    const day = cairoDay("2026-10-29T12:00:00Z");
    const startsAt = cairoWallClockToUtc(day, 22, 0).toISOString();
    expect(slotRows({ startsAt, durationMinutes: 120 } as Parameters<typeof slotRows>[0])).toEqual(band("2026-10-29", [22, 0], [24, 0]));
  });
});
