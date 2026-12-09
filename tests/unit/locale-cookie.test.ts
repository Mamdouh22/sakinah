import { describe, expect, it } from "vitest";
import { buildLocaleCookie, parseLocaleCookie } from "@/i18n/locale-cookie";

describe("locale cookie", () => {
  it("accepts ar and en", () => {
    expect(parseLocaleCookie("ar")).toBe("ar");
    expect(parseLocaleCookie("en")).toBe("en");
  });
  it("falls back to Arabic for empty, unknown and malformed values", () => {
    for (const v of [undefined, null, "", "fr", "EN", "en ", "en;ar", "<script>", "ar,en"]) expect(parseLocaleCookie(v)).toBe("ar");
  });
  it("builds a one-year, SameSite=Lax cookie holding only the locale", () => {
    const c = buildLocaleCookie("en");
    expect(c).toBe("NEXT_LOCALE=en; Path=/; Max-Age=31536000; SameSite=Lax");
  });
});
