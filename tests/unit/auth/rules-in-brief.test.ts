import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Constitution X and analysis finding C1: a rule changes in brief.md first, then spec.md, then code.
// These requirements are written in both files with the same wording. If one changes alone, this test fails.
const brief = readFileSync("brief.md", "utf8");
const spec = readFileSync("specs/002-accounts-sign-in/spec.md", "utf8");

const IDS = ["FR-003a", "FR-007a", "FR-010", "FR-011", "FR-016", "FR-018", "FR-023"] as const;

const squash = (text: string) => text.replace(/\s+/g, " ").trim();

function specSentence(id: string): string {
  const line = spec.split(/\r?\n/).find((l) => l.startsWith(`- **${id}**:`));
  if (!line) throw new Error(`${id} is not in spec.md`);
  return squash(line.slice(line.indexOf("**:") + 3));
}

describe("brief.md and spec.md carry the same account rules", () => {
  const briefText = squash(brief);

  for (const id of IDS) {
    it(`${id} has the same wording in brief.md and spec.md`, () => {
      const sentence = specSentence(id);
      expect(sentence.length).toBeGreaterThan(40);
      expect(briefText).toContain(sentence);
    });
  }

  it("the brief says the 7-day purge is a daily job", () => {
    expect(briefText).toContain("deleted automatically 7 days after it was created, by a daily scheduled job");
  });
});
