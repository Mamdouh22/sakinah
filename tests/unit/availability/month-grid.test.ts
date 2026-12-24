import { describe, expect, it } from "vitest";
import { heatLevel, monthGridDays, monthOf, shiftMonth } from "@/lib/availability/month-grid";

describe("heat levels (design system, Heat month rules)", () => {
  it.each([
    [0, 0],
    [1, 1],
    [2, 1],
    [3, 2],
    [4, 2],
    [5, 3],
    [12, 3],
  ])("%i slots is level %i", (count, level) => expect(heatLevel(count)).toBe(level));
});

describe("the month grid", () => {
  it("runs whole Sunday-to-Saturday weeks around the month (January 2027: 42 days, 27 Dec to 6 Feb)", () => {
    const days = monthGridDays("2027-01")!;
    expect(days).toHaveLength(42);
    expect(days[0].key).toBe("2026-12-27");
    expect(days[0].weekday).toBe(0);
    expect(days[41].key).toBe("2027-02-06");
    expect(days[41].weekday).toBe(6);
    expect(days.filter((d) => monthOf(d) === "2027-01")).toHaveLength(31);
  });

  it("is only five rows when the month fits (February 2027: 31 Jan to 6 Mar)", () => {
    const days = monthGridDays("2027-02")!;
    expect(days).toHaveLength(35);
    expect(days[0].key).toBe("2027-01-31");
    expect(days[34].key).toBe("2027-03-06");
  });

  it("refuses anything that is not a month", () => {
    for (const bad of ["", "2027", "2027-13", "2027-00", "2027-1", "2027-01-05", "1999-12", "2101-01", "abc"]) expect(monthGridDays(bad), bad).toBeNull();
  });

  it("steps across the year end in both directions and refuses a bad month", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(shiftMonth("2027-03", 0)).toBe("2027-03");
    expect(shiftMonth("nope", 1)).toBeNull();
  });
});

describe("loadMonthCore guards (FR-015)", () => {
  const deps = (role: string | null) => ({ db: null as never, now: () => new Date(), account: role ? { id: "00000000-0000-4000-8000-000000000001", role: role as never } : null });
  it.each([null, "applicant", "rejected", "client", "admin"])("answers a %s account with access.denied before reading anything", async (role) => {
    const { loadMonthCore } = await import("@/lib/availability/month-heat");
    expect(await loadMonthCore(deps(role), { month: "2027-01" })).toEqual({ ok: false, code: "access.denied" });
  });
  it("refuses a bad month for a professional, also before reading", async () => {
    const { loadMonthCore } = await import("@/lib/availability/month-heat");
    expect(await loadMonthCore(deps("professional"), { month: "2027-13" })).toEqual({ ok: false, code: "slot.invalid" });
    expect(await loadMonthCore(deps("professional"), {})).toEqual({ ok: false, code: "slot.invalid" });
  });
});
