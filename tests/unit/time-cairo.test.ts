import { afterEach, describe, expect, it } from "vitest";
import { cairoDay, cairoWallClockToUtc, formatTime, shiftDays } from "@/lib/time";

// research R-04: Cairo wall-clock to UTC. An ordinary present-day round trip; the historical summer-offset proof (SC-004) is Stage 4.
const original = process.env.TZ;
afterEach(() => {
  if (original === undefined) delete process.env.TZ;
  else process.env.TZ = original;
});

describe("cairoWallClockToUtc", () => {
  const day = cairoDay("2027-01-12T12:00:00Z");

  it("builds the instant at which Cairo shows that time, and formatTime shows it back", () => {
    for (const [h, m, en, ar] of [
      [6, 0, "6:00 AM", "6:00 ص"],
      [10, 15, "10:15 AM", "10:15 ص"],
      [13, 45, "1:45 PM", "1:45 م"],
      [22, 0, "10:00 PM", "10:00 م"],
    ] as const) {
      const instant = cairoWallClockToUtc(day, h, m);
      expect(formatTime(instant, "en")).toBe(en);
      expect(formatTime(instant, "ar")).toBe(ar);
      expect(cairoDay(instant).key).toBe(day.key);
    }
  });

  it("is a whole number of minutes, and 00:00 is the start of the Cairo day", () => {
    const start = cairoWallClockToUtc(day, 0, 0);
    expect(start.getTime() % 60_000).toBe(0);
    expect(cairoDay(start).key).toBe(day.key);
    expect(cairoDay(start.getTime() - 60_000).key).toBe(shiftDays(day, -1).key);
  });

  it("gives the same answer whatever time zone the computer or server runs in", () => {
    const expected = cairoWallClockToUtc(day, 10, 30).toISOString();
    for (const tz of ["UTC", "America/Los_Angeles", "Asia/Tokyo", "Pacific/Kiritimati"]) {
      process.env.TZ = tz;
      expect(cairoWallClockToUtc(day, 10, 30).toISOString(), tz).toBe(expected);
      expect(formatTime(cairoWallClockToUtc(day, 10, 30), "en"), tz).toBe("10:30 AM");
    }
  });
});
