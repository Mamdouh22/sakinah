import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ERROR_CODES, messageKey } from "@/lib/validation";

type Tree = { [k: string]: string | Tree };
const load = (l: string) => JSON.parse(readFileSync(`messages/${l}.json`, "utf8")) as Tree;
const lookup = (tree: Tree, path: string): unknown => path.split(".").reduce<unknown>((n, k) => (n && typeof n === "object" ? (n as Tree)[k] : undefined), tree);
const flat = (t: Tree, prefix = "", out: string[] = []): string[] => {
  for (const [k, v] of Object.entries(t)) {
    if (typeof v === "string") out.push(prefix + k);
    else flat(v, `${prefix}${k}.`, out);
  }
  return out;
};

describe("validation messages (contracts/validation-module.md guarantees)", () => {
  for (const lang of ["ar", "en"]) {
    it(`every error code has a non-empty message in ${lang}`, () => {
      const validation = load(lang).validation as Tree;
      for (const code of ERROR_CODES) {
        const message = lookup(validation, messageKey(code));
        expect(typeof message, `${lang}: ${code}`).toBe("string");
        expect((message as string).trim().length, `${lang}: ${code}`).toBeGreaterThan(0);
      }
    });
    it(`the validation namespace has no extra keys in ${lang}`, () => {
      const keys = flat(load(lang).validation as Tree).sort();
      expect(keys).toEqual([...ERROR_CODES].map(messageKey).sort());
    });
  }
  it("no message shows a person's gender or names a professional as the subject", () => {
    for (const lang of ["ar", "en"]) {
      const text = JSON.stringify(load(lang).validation);
      expect(text).not.toMatch(/أخصائي|معالج|عميل/);
    }
  });
});
