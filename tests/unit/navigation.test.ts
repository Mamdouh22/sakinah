import { describe, expect, it } from "vitest";
import { CLIENT_NAV, PROFESSIONAL_NAV, isActive, isMoreActive } from "@/config/navigation";

describe("navigation config (data-model.md Navigation entry.placement)", () => {
  it("has 5 client entries, all on the bar", () => {
    expect(CLIENT_NAV).toHaveLength(5);
    expect(CLIENT_NAV.every((e) => e.placement === "bar" && e.area === "client")).toBe(true);
  });

  it("has 8 professional entries: 3 on the bar and 5 in More", () => {
    expect(PROFESSIONAL_NAV).toHaveLength(8);
    expect(PROFESSIONAL_NAV.filter((e) => e.placement === "bar").map((e) => e.id)).toEqual(["calendar", "bookings", "clients"]);
    expect(PROFESSIONAL_NAV.filter((e) => e.placement === "more").map((e) => e.id)).toEqual(["profile", "hours", "referrals", "billing", "settings"]);
  });

  it("uses different bookings labels for the bar and the sidebar", () => {
    const bookings = PROFESSIONAL_NAV.find((e) => e.id === "bookings")!;
    expect(bookings.labelKey).toBe("pro.bookingsSidebar");
    expect(bookings.barLabelKey).toBe("pro.bookingsBar");
  });

  it("has unique ids and hrefs per area", () => {
    for (const list of [CLIENT_NAV, PROFESSIONAL_NAV]) {
      expect(new Set(list.map((e) => e.id)).size).toBe(list.length);
      expect(new Set(list.map((e) => e.href)).size).toBe(list.length);
    }
  });
});

describe("active entry (FR-012b)", () => {
  const calendar = PROFESSIONAL_NAV.find((e) => e.id === "calendar")!;
  const billing = PROFESSIONAL_NAV.find((e) => e.id === "billing")!;
  it("matches the page and pages beneath it, not look-alike prefixes", () => {
    expect(isActive(calendar, "/pro/calendar")).toBe(true);
    expect(isActive(calendar, "/pro/calendar/2026-12-10")).toBe(true);
    expect(isActive(calendar, "/pro/calendars")).toBe(false);
    expect(isActive(calendar, "/pro")).toBe(false);
  });
  it("marks More active only on the five entries inside it", () => {
    for (const e of PROFESSIONAL_NAV) expect(isMoreActive(PROFESSIONAL_NAV, e.href)).toBe(e.placement === "more");
    expect(isMoreActive(PROFESSIONAL_NAV, billing.href)).toBe(true);
    expect(isMoreActive(PROFESSIONAL_NAV, "/pro/calendar")).toBe(false);
  });
});
