import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EMAIL_TOKEN_SOURCES, TOKEN_NAMES } from "@/theme/tokens";

const css = readFileSync(new URL("../../src/theme/theme.css", import.meta.url), "utf8");

describe("design tokens", () => {
  it("defines every listed token in theme.css", () => {
    for (const name of TOKEN_NAMES) expect(css).toContain(`--${name}:`);
  });
  it("uses the approved contrast values", () => {
    expect(css).toMatch(/--field:\s*#828c86/i);
    expect(css).toMatch(/--ink-3:\s*#5f6b65/i);
    expect(css).toMatch(/--on-sage:\s*#14281e/i);
  });
  it("has one light theme only", () => {
    expect(css).not.toMatch(/prefers-color-scheme:\s*dark|\.dark\b/);
  });
  it("defines the accounts-slice values (G30 to G39)", () => {
    expect(css).toMatch(/--auth-card-max:\s*480px/);
    expect(css).toMatch(/--email-max:\s*560px/);
    expect(css).toMatch(/--hit-show-password:\s*44px/);
  });
  it("keeps the email copy of each value equal to theme.css (G39)", () => {
    for (const [name, value] of EMAIL_TOKEN_SOURCES) {
      const match = css.match(new RegExp("--" + name + ":\\s*([^;]+);"));
      expect(match, name).not.toBeNull();
      expect(match![1].trim().toLowerCase(), name).toBe(value.toLowerCase());
    }
  });
});
