import { describe, expect, it } from "vitest";
import { CLIENT_NAV, PROFESSIONAL_NAV } from "@/config/navigation";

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
