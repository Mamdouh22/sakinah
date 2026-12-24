import { afterEach, describe, expect, it } from "vitest";
import { cairoDay, cairoWallClockToUtc, formatTime, shiftDays } from "@/lib/time";

// research R-04: Cairo wall-clock to UTC. An ordinary present-day round trip, then the historical summer-offset proof (SC-004, Stage 4).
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

// SC-004, Stage 4. The expected UTC instants below are written out by hand from Egypt's real clock history
// (checked against the zone database), not computed with the function under test, so the proof is not circular.
// Egypt used +03:00 in summer 2014 (15 May to 25 Sep, paused for Ramadan 26 Jun to 31 Jul) and again from 28 Apr 2023
// (the clocks jumped at 00:00 to 01:00 on Fri 28 Apr 2023 and went back at 24:00 on Thu 26 Oct 2023). Otherwise +02:00.
describe("cairoWallClockToUtc on historical dates with different UTC offsets", () => {
  const at = (iso: string, h: number, m: number) => cairoWallClockToUtc(cairoDay(`${iso}T12:00:00Z`), h, m);
  const shows = (instant: Date) => [formatTime(instant, "en"), formatTime(instant, "ar")];

  it("2023-05-01 (summer offset, +03:00) and 2023-11-01 (+02:00): same wall time, UTC instants one hour apart", () => {
    const summer = at("2023-05-01", 10, 30);
    const winter = at("2023-11-01", 10, 30);
    expect(summer.toISOString()).toBe("2023-05-01T07:30:00.000Z");
    expect(winter.toISOString()).toBe("2023-11-01T08:30:00.000Z");
    expect(shows(summer)).toEqual(["10:30 AM", "10:30 ص"]);
    expect(shows(winter)).toEqual(["10:30 AM", "10:30 ص"]);
    expect(cairoDay(summer).key).toBe("2023-05-01");
    expect(cairoDay(winter).key).toBe("2023-11-01");
  });

  it("2014-06-15 (+03:00) and 2014-12-15 (+02:00): an earlier DST era gives the same result", () => {
    const summer = at("2014-06-15", 18, 0);
    const winter = at("2014-12-15", 18, 0);
    expect(summer.toISOString()).toBe("2014-06-15T15:00:00.000Z");
    expect(winter.toISOString()).toBe("2014-12-15T16:00:00.000Z");
    expect(shows(summer)).toEqual(["6:00 PM", "6:00 م"]);
    expect(shows(winter)).toEqual(["6:00 PM", "6:00 م"]);
  });

  it("is not a fixed month rule: 2014-07-15 was inside the Ramadan pause, so +02:00 in the middle of summer", () => {
    const paused = at("2014-07-15", 10, 0);
    expect(paused.toISOString()).toBe("2014-07-15T08:00:00.000Z");
    expect(shows(paused)).toEqual(["10:00 AM", "10:00 ص"]);
    expect(at("2014-08-15", 10, 0).toISOString()).toBe("2014-08-15T07:00:00.000Z");
  });

  it("the real 2023 spring-forward day: the day starts after the skipped hour, and the offset changes mid-week", () => {
    // Thu 27 Apr is +02:00, Fri 28 Apr is +03:00. 00:00 on 28 Apr does not exist (clocks jump to 01:00), so it resolves to 01:00.
    expect(at("2023-04-27", 12, 0).toISOString()).toBe("2023-04-27T10:00:00.000Z");
    expect(at("2023-04-28", 0, 0).toISOString()).toBe("2023-04-27T22:00:00.000Z");
    expect(at("2023-04-28", 1, 0).toISOString()).toBe("2023-04-27T22:00:00.000Z");
    expect(at("2023-04-28", 12, 0).toISOString()).toBe("2023-04-28T09:00:00.000Z");
    expect(shows(at("2023-04-28", 12, 0))).toEqual(["12:00 PM", "12:00 م"]);
  });

  it("the real 2023 fall-back day: Thu 26 Oct is +03:00 until midnight, Fri 27 Oct is +02:00 all day", () => {
    expect(at("2023-10-26", 12, 0).toISOString()).toBe("2023-10-26T09:00:00.000Z");
    expect(at("2023-10-26", 22, 0).toISOString()).toBe("2023-10-26T19:00:00.000Z");
    // The clocks went back at 21:00Z, so 00:00 on 27 Oct (+02:00) is 22:00Z, and 26 Oct was a 25-hour day.
    expect(at("2023-10-27", 0, 0).toISOString()).toBe("2023-10-26T22:00:00.000Z");
    expect(at("2023-10-27", 0, 0).getTime() - at("2023-10-26", 0, 0).getTime()).toBe(25 * 3_600_000);
    expect(at("2023-10-27", 12, 0).toISOString()).toBe("2023-10-27T10:00:00.000Z");
    expect(shows(at("2023-10-27", 12, 0))).toEqual(["12:00 PM", "12:00 م"]);
  });

  it("gives the same answer whatever time zone the computer or server runs in", () => {
    for (const tz of ["UTC", "America/Los_Angeles", "Asia/Tokyo"]) {
      process.env.TZ = tz;
      expect(at("2023-05-01", 10, 30).toISOString(), tz).toBe("2023-05-01T07:30:00.000Z");
      expect(at("2023-11-01", 10, 30).toISOString(), tz).toBe("2023-11-01T08:30:00.000Z");
    }
  });
});
