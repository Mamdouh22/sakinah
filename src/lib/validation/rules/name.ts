import type { Result } from "../codes";

// One character of a name: a letter or a combining mark (Arabic diacritics), in the Arabic or Latin script only.
const NAME_CHAR = /^[\p{Script=Arabic}\p{Script=Latin}\p{M}]$/u;
const IS_LETTER_OR_MARK = /^[\p{L}\p{M}]$/u;

/**
 * Brief section 8: at least 3 letters (spaces do not count), letters only (Arabic or Latin), at least two words.
 * Surrounding and repeated spaces are removed. The value returned has single spaces between words.
 */
export function name(value: string): Result {
  const words = value.trim().split(/\s+/).filter(Boolean);
  const clean = words.join(" ");
  const letters = clean.replace(/ /g, "");
  if ([...letters].length < 3) return { ok: false, code: "name.tooShort" };
  for (const char of letters) {
    if (!IS_LETTER_OR_MARK.test(char) || !NAME_CHAR.test(char)) return { ok: false, code: "name.lettersOnly" };
  }
  if (words.length < 2) return { ok: false, code: "name.twoWords" };
  return { ok: true, value: clean };
}
