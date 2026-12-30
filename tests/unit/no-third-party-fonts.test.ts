import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

function walk(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, acc);
    else if (/\.(tsx?|css|jsx?|mjs)$/.test(name)) acc.push(p);
  }
  return acc;
}

describe("self-hosted fonts and icons", () => {
  it("has no external font or icon URL in src/", () => {
    const root = fileURLToPath(new URL("../../src", import.meta.url));
    const offenders = walk(root).filter((f) => /https?:\/\/(fonts\.|[^"'\s)]*(googleapis|gstatic))/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
