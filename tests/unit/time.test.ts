import { describe, expect, it } from "vitest";
import { cairoDay, formatDate, formatTime, formatTimeRange, formatWeekday, shiftDays, shiftWeek, weekOf } from "@/lib/time";

/** UTC offset of Africa/Cairo at an instant, in hours, read from the zone database. */
function offsetHours(instant: Date): number {
  const part = new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Cairo", timeZoneName: "shortOffset" })
    .formatToParts(instant)
    .find((p) => p.type === "timeZoneName")!.value; // "GMT+2" or "GMT+3"
  return Number(part.replace("GMT", ""));
}

/** First UTC instant (to the minute) of a Cairo calendar day, searched from the zone database. */
function startOfCairoDay(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  let t = Date.UTC(y, m - 1, d) - 4 * 3600_000;
  while (cairoDay(t).key !== key) t += 60_000;
  return t;
}

/** The Cairo day on which the offset changes inside a month, found by scanning noon UTC each day. */
function transitionDay(year: number, month: number): string | null {
  let prev = offsetHours(new Date(Date.UTC(year, month - 1, 1, 12)));
  for (let d = 2; d <= 31; d++) {
    const date = new Date(Date.UTC(year, month - 1, d, 12));
    if (date.getUTCMonth() !== month - 1) break;
    const now = offsetHours(date);
    if (now !== prev) return cairoDay(date).key;
    prev = now;
  }
  return null;
}

describe("time (data-model.md Cairo calendar day.date)", () => {
  it("has full ICU data", () => {
    expect(new Intl.DateTimeFormat("ar-EG", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 10, 1)))).toBe("نوفمبر");
  });

  it("shows different Cairo offsets in winter and summer", () => {
    expect(offsetHours(new Date("2026-01-15T12:00:00Z"))).toBe(2);
    expect(offsetHours(new Date("2026-07-15T12:00:00Z"))).toBe(3);
    expect(formatTime("2026-01-15T12:00:00Z", "en")).toBe("2:00 PM");
    expect(formatTime("2026-07-15T12:00:00Z", "en")).toBe("3:00 PM");
  });

  it("finds one transition in April and one in October 2026; the clock-change days are 23 and 25 hours long", () => {
    const spring = transitionDay(2026, 4); // first Cairo day whose noon is on summer time: Friday, the 23-hour day
    const autumnFirstWinterNoon = transitionDay(2026, 10);
    expect(spring).not.toBeNull();
    expect(autumnFirstWinterNoon).not.toBeNull();
    const autumn = shiftDays(cairoDay(startOfCairoDay(autumnFirstWinterNoon!)), -1).key; // Thursday, the 25-hour day
    for (const [key, hours] of [[spring!, 23], [autumn, 25]] as const) {
      const next = shiftDays(cairoDay(startOfCairoDay(key)), 1).key;
      expect((startOfCairoDay(next) - startOfCairoDay(key)) / 3600_000).toBe(hours);
    }
    // Egypt: summer time starts on the last Friday of April and ends after the last Thursday of October.
    expect(new Date(spring + "T12:00:00Z").getUTCDay()).toBe(5);
    expect(new Date(autumn + "T12:00:00Z").getUTCDay()).toBe(4);
  });

  it("assigns instants near Cairo midnight to the right Cairo day", () => {
    expect(cairoDay("2026-01-15T21:59:00Z").key).toBe("2026-01-15");
    expect(cairoDay("2026-01-15T22:00:00Z").key).toBe("2026-01-16");
    expect(cairoDay("2026-07-15T20:59:00Z").key).toBe("2026-07-15");
    expect(cairoDay("2026-07-15T21:00:00Z").key).toBe("2026-07-16");
  });

  it("weeks start on Sunday and contain seven days", () => {
    const week = weekOf("2026-11-10T09:00:00Z"); // Tuesday 10 November
    expect(week.map((d) => d.key)).toEqual([
      "2026-11-08", "2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13", "2026-11-14",
    ]);
    expect(week[0].weekday).toBe(0);
    expect(week[6].weekday).toBe(6);
    expect(weekOf("2026-11-08T09:00:00Z")[0].key).toBe("2026-11-08"); // a Sunday is its own week start
    expect(weekOf("2026-11-14T09:00:00Z")[0].key).toBe("2026-11-08"); // a Saturday is the week end
  });

  it("shifts weeks by calendar days across month, year and clock-change boundaries", () => {
    expect(shiftWeek(cairoDay("2026-12-30T09:00:00Z"), 1).key).toBe("2027-01-06");
    expect(shiftWeek(cairoDay("2026-03-01T09:00:00Z"), -1).key).toBe("2026-02-22");
    expect(weekOf("2026-12-31T09:00:00Z").map((d) => d.key)).toContain("2027-01-02");
    // A week shifted across the spring clock change keeps its weekday and lands exactly seven calendar days later.
    const springDay = cairoDay(startOfCairoDay(transitionDay(2026, 4)!));
    const before = shiftDays(springDay, -3);
    const after = shiftWeek(before, 1);
    expect(after.weekday).toBe(before.weekday);
    expect(after.key).toBe(shiftDays(before, 7).key);
  });

  it("formats dates in Arabic and English with Western digits", () => {
    expect(formatDate("2026-11-10T09:00:00Z", "ar")).toBe("الثلاثاء 10 نوفمبر");
    // Newer ICU data (Node 24 and later) drops the comma after the weekday; both are correct English.
    expect(formatDate("2026-11-10T09:00:00Z", "en")).toMatch(/^Tuesday,? 10 November$/);
    expect(formatWeekday(cairoDay("2026-11-08T09:00:00Z"), "ar")).toBe("الأحد");
    expect(formatWeekday(cairoDay("2026-11-08T09:00:00Z"), "en")).toBe("Sunday");
  });

  it("formats 12-hour times and en-dash ranges", () => {
    expect(formatTime("2026-11-10T08:00:00Z", "ar")).toBe("10:00 ص");
    expect(formatTime("2026-11-10T19:12:00Z", "ar")).toBe("9:12 م");
    expect(formatTime("2026-11-10T08:00:00Z", "en")).toBe("10:00 AM");
    expect(formatTimeRange("2026-11-10T08:00:00Z", "2026-11-10T08:50:00Z", "ar")).toBe("10:00 ص – 10:50 ص");
    expect(formatTimeRange("2026-11-10T08:00:00Z", "2026-11-10T08:50:00Z", "en")).toBe("10:00 AM – 10:50 AM");
  });

  it("never produces Arabic-Indic digits", () => {
    const text = [formatDate("2026-11-10T09:00:00Z", "ar"), formatTime("2026-11-10T19:12:00Z", "ar")].join(" ");
    expect(text).not.toMatch(/[٠-٩۰-۹]/);
  });
});
