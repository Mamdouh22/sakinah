import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain JS module
import { REQUIRED_DIRS, filesChecked, findViolations, uncoveredDirs } from "../../scripts/check-tokens.mjs";

const fixture = (name: string) => readFileSync(new URL(`../fixtures/tokens/${name}`, import.meta.url), "utf8");

describe("check-tokens (SC-007, FR-002)", () => {
  it("passes clean token-only code", () => {
    expect(findViolations(fixture("good.tsx"))).toEqual([]);
  });

  it("fails on hard-coded colours of every kind", () => {
    const found = findViolations(fixture("bad-colour.tsx")).map((v: { rule: string }) => v.rule);
    expect(found).toContain("hex colour");
    expect(found).toContain("colour function");
    expect(found).toContain("palette colour class");
    expect(found).toContain("arbitrary colour class");
  });

  it("fails on arbitrary size, spacing, radius and type values", () => {
    const matches = findViolations(fixture("bad-size.tsx")).map((v: { match: string }) => v.match);
    for (const m of ["text-[17px]", "p-[13px]", "rounded-[18px]", "h-[38px]", "md:min-h-[2.4rem]"]) {
      expect(matches).toContain(m);
    }
  });

  it("allows viewport-relative values, calc over tokens and CSS variables", () => {
    expect(findViolations('<div className="max-h-[90dvh] w-[calc(100%-var(--s5))] bg-[var(--sand)] before:content-[attr(data-label)]" />')).toEqual([]);
  });

  it("catches hard-coded colours in email-style inline styles and passes token-built ones (T077)", () => {
    const bad = findViolations(fixture("bad-email.tsx")).map((v: { rule: string }) => v.rule);
    expect(bad).toContain("hex colour");
    expect(bad).toContain("colour function");
    expect(bad).toContain("named colour in a style");
    expect(findViolations(fixture("good-email.tsx"))).toEqual([]);
  });

  it("always scans src/lib/email and src/components/auth, and notices when one has nothing to scan (T077)", () => {
    const files: string[] = filesChecked(process.cwd());
    for (const dir of REQUIRED_DIRS) expect(files.some((f) => f.startsWith(`${dir}/`)), dir).toBe(true);
    expect(files).toContain("src/lib/email/templates.tsx");
    expect(files).toContain("src/components/auth/SignInForm.tsx");
    expect(files).not.toContain("src/theme/theme.css");
    expect(uncoveredDirs(files)).toEqual([]);
    expect(uncoveredDirs(["src/lib/email/a.ts"])).toEqual(["src/components/auth"]);
  });
});
