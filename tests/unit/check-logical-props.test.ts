import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain JS module
import { findViolations } from "../../scripts/check-logical-props.mjs";

const fixture = (name: string) => readFileSync(new URL(`../fixtures/logical/${name}`, import.meta.url), "utf8");

describe("check-logical-props", () => {
  it("passes logical utilities", () => {
    expect(findViolations(fixture("good.tsx"))).toEqual([]);
  });
  it("fails on every physical utility", () => {
    const matches = findViolations(fixture("bad.tsx")).map((v: { match: string }) => v.match);
    for (const m of ["ml-2", "pr-4", "left-0", "text-left", "border-r", "md:rounded-l-lg", "float-right"]) expect(matches).toContain(m);
  });
  it("fails on the bare rtl: and ltr: variants but accepts dir-rtl: and dir-ltr:", () => {
    const bad = findViolations('<i className="rtl:-scale-x-100 md:ltr:ms-2" />').map((v: { match: string }) => v.match);
    expect(bad).toEqual(["rtl:-scale-x-100", "md:ltr:ms-2"]);
    expect(findViolations('<i className="dir-rtl:-scale-x-100 dir-ltr:ms-2" />')).toEqual([]);
  });
  it("honours the physical-ok marker", () => {
    expect(findViolations('<div className="ml-2" /> // physical-ok')).toEqual([]);
  });
  it("does not flag words that merely contain the letters", () => {
    expect(findViolations('<div className="leftover-class flex-right-aligned-text" />')).toEqual([]);
  });
});
