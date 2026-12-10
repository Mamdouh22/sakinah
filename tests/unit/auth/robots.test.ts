import { afterEach, describe, expect, it, vi } from "vitest";
import robots from "@/app/robots";

/** tasks.md T066: /admin is disallowed for search engines, before and after launch. */
afterEach(() => vi.unstubAllEnvs());

describe("robots", () => {
  it("disallows everything before launch", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SITE_LAUNCHED", "false");
    expect(robots().rules).toEqual({ userAgent: "*", disallow: "/" });
  });

  it("still disallows the admin area after launch, in both languages", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SITE_LAUNCHED", "true");
    expect(robots().rules).toEqual({ userAgent: "*", allow: "/", disallow: ["/admin", "/en/admin"] });
  });
});
