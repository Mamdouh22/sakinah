import { describe, expect, it } from "vitest";
import { calculateCreationDeadlines, elapsedMilliseconds } from "@/lib/booking/notice";
import { cairoDay, formatDate, formatTime } from "@/lib/time";
import { checkNewSlot } from "@/lib/availability/slots";

const fixtures = [
  { name: "spring", createdAt: "2026-04-23T16:00:00Z", startsAt: "2026-04-24T12:00:00Z", cutoff: "2026-04-24T00:00:00Z", expected: "3:00 PM", date: /24 April/ },
  { name: "autumn", createdAt: "2026-10-29T16:00:00Z", startsAt: "2026-10-30T12:00:00Z", cutoff: "2026-10-30T00:00:00Z", expected: "2:00 PM", date: /30 October/ },
] as const;

describe("Cairo booking instants across DST", () => {
  it.each(fixtures)("keeps $name hold at eight elapsed hours and displays the session in Cairo in both locales", (fixture) => {
    const createdAt = new Date(fixture.createdAt);
    const startsAt = new Date(fixture.startsAt);
    const savedStartsAt = startsAt.toISOString();
    const deadlines = calculateCreationDeadlines(createdAt, startsAt, 24, "standard");
    expect(deadlines?.uploadCutoffAt.toISOString()).toBe(new Date(fixture.cutoff).toISOString());
    expect(elapsedMilliseconds(createdAt, deadlines!.uploadCutoffAt)).toBe(8 * 60 * 60_000);
    expect(startsAt.toISOString()).toBe(savedStartsAt);
    expect(formatTime(startsAt, "en")).toBe(fixture.expected);
    expect(formatDate(startsAt, "en")).toMatch(fixture.date);
    expect(formatTime(startsAt, "ar")).toMatch(fixture.name === "spring" ? /3:00/ : /2:00/);
    expect(cairoDay(startsAt).key).toBe(fixture.name === "spring" ? "2026-04-24" : "2026-10-30");
  });

  it("counts the repeated autumn hour as elapsed time, not wall-clock offset", () => {
    const before = new Date("2026-10-29T20:59:59Z");
    const after = new Date("2026-10-29T21:00:00Z");
    expect(formatTime(before, "en")).toBe("11:59 PM");
    expect(formatTime(after, "en")).toBe("11:00 PM");
    expect(elapsedMilliseconds(before, after)).toBe(1_000);
    const cutoff = new Date("2026-10-30T00:00:00Z");
    expect(elapsedMilliseconds(after, cutoff)).toBe(3 * 60 * 60_000);
  });

  it("groups by Cairo date/weekday instead of UTC or the device zone and accepts only a daytime session", () => {
    const instant = new Date("2026-04-23T22:30:00Z");
    const deviceDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(instant);
    expect(instant.toISOString().slice(0, 10)).toBe("2026-04-23");
    expect(cairoDay(instant).key).toBe("2026-04-24");
    expect(cairoDay(instant).weekday).toBe(5);
    expect(deviceDate).toBe("2026-04-23");
    const day = cairoDay("2026-04-24T12:00:00Z");
    const daytime = checkNewSlot({ day, hour: 15, minute: 0, durationMinutes: 60 }, new Date("2026-04-23T12:00:00Z"));
    expect(daytime.ok).toBe(true);
  });
});
