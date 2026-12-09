import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain JS module
import { analyse } from "../../scripts/check-translations.mjs";

const usage = readFileSync(new URL("../fixtures/translations/usage.tsx", import.meta.url), "utf8");
const files = [{ path: "usage.tsx", text: usage }];

describe("check-translations (FR-010, SC-005)", () => {
  it("passes complete, matching, used keys", () => {
    const ar = { ui: { hello: "مرحبا {name}" } };
    const en = { ui: { hello: "Hello {name}" } };
    const errors = analyse({ ar, en, files: [{ path: "x.tsx", text: 'const t = useTranslations("ui"); t("hello")' }] });
    expect(errors).toEqual([]);
  });

  it("fails on a key missing from one language", () => {
    const errors = analyse({ ar: { ui: { hello: "a" } }, en: { ui: {} }, files: [], owned: [] });
    expect(errors).toContain("missing in en: ui.hello");
  });

  it("fails on empty values", () => {
    const errors = analyse({ ar: { ui: { hello: " " } }, en: { ui: { hello: "x" } }, files: [], owned: [] });
    expect(errors.some((e: string) => e.startsWith("empty value in ar"))).toBe(true);
  });

  it("fails on differing placeholders", () => {
    const errors = analyse({ ar: { ui: { n: "{count} عنصر" } }, en: { ui: { n: "{total} items" } }, files: [], owned: [] });
    expect(errors.some((e: string) => e.startsWith("placeholders differ for ui.n"))).toBe(true);
  });

  it("fails on Arabic-Indic digits in either file", () => {
    const errors = analyse({ ar: { ui: { n: "١٢٣" } }, en: { ui: { n: "123" } }, files: [], owned: [] });
    expect(errors.some((e: string) => e.includes("Arabic-Indic digit in ar"))).toBe(true);
  });

  it("fails on a key used in code but missing from the files", () => {
    const errors = analyse({ ar: { ui: { hello: "a" } }, en: { ui: { hello: "a" } }, files, owned: [] });
    expect(errors.some((e: string) => e.includes("missing key used in usage.tsx") && e.includes("ui.missing.one"))).toBe(true);
  });

  it("reports unused keys only in owned namespaces", () => {
    const ar = { ui: { hello: "a", spare: "b" }, later: { unused: "c" } };
    const en = { ui: { hello: "a", spare: "b" }, later: { unused: "c" } };
    const errors = analyse({ ar, en, files: [{ path: "x.tsx", text: 'const t = useTranslations("ui"); t("hello")' }], owned: ["ui"] });
    expect(errors).toEqual(["unused key in an owned namespace: ui.spare"]);
  });
});
