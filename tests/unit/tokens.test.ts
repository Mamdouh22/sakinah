import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TOKEN_NAMES } from "@/theme/tokens";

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
});
