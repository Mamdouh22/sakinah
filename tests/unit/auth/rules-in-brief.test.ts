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

// Slice 003 (tasks.md T105, owner decision 2026-12-13): the numbers in the code are checked against brief.md section 8 and
// the security section directly. brief.md is the source: nothing here is copied into spec.md, and brief.md is not edited
// by this test or by the code. If a number changes in one place only, this fails.
import { DOCUMENT_LINK_SECONDS } from "@/lib/onboarding/documents-access";
import { ALLOWED_DOCUMENT_TYPES, CERTIFICATES_MAX, MAX_DOCUMENT_BYTES, NAME_MAX_LENGTH, REASON_MAX, REASON_MIN, SPECIALTIES_MAX, SPECIALTIES_MIN, YEARS_MAX, YEARS_MIN } from "@/lib/validation/limits";
import { RULES, type Bucket } from "@/lib/rate-limit/policy";

describe("slice 003: brief.md and the code carry the same onboarding numbers", () => {
  const text = squash(brief);
  const line = (start: string) => {
    const found = brief.split(/\r?\n/).find((l) => l.startsWith(start));
    if (!found) throw new Error(`brief.md has no line starting ${start}`);
    return squash(found);
  };

  it("name: at most 100 characters", () => {
    expect(Number(/at most (\d+) characters/.exec(line("- **Name:**"))![1])).toBe(NAME_MAX_LENGTH);
  });

  it("years of experience: a whole number, 0 to 60", () => {
    const [, low, high] = /whole number, (\d+)–(\d+)/.exec(line("- **Years of experience:**"))!;
    expect([Number(low), Number(high)]).toEqual([YEARS_MIN, YEARS_MAX]);
  });

  it("specialties: 1 to 5", () => {
    const [, low, high] = /(\d+) to (\d+), chosen from the fixed list/.exec(line("- **Specialties (application):**"))!;
    expect([Number(low), Number(high)]).toEqual([SPECIALTIES_MIN, SPECIALTIES_MAX]);
  });

  it("application documents: JPG, PNG or PDF, 4 MB each, exactly 1 identity document and up to 5 certificates", () => {
    const rule = line("- **Application documents");
    expect(Number(/at most (\d+) MB each/.exec(rule)![1]) * 1024 * 1024).toBe(MAX_DOCUMENT_BYTES);
    expect(rule).toContain("Exactly 1 identity document");
    expect(Number(/up to (\d+) certificates/.exec(rule)![1])).toBe(CERTIFICATES_MAX);
    expect([...ALLOWED_DOCUMENT_TYPES].sort()).toEqual(["application/pdf", "image/jpeg", "image/png"]);
  });

  it("review reason: required, 10 to 500 characters", () => {
    const [, low, high] = /(\d+)–(\d+) characters/.exec(line("- **Review reason"))!;
    expect([Number(low), Number(high)]).toEqual([REASON_MIN, REASON_MAX]);
  });

  it("a document link stops working after 60 seconds", () => {
    expect(Number(/A link to a stored document \(application documents\) MUST stop working (\d+) seconds after it is issued/.exec(text)![1])).toBe(DOCUMENT_LINK_SECONDS);
  });

  // Each new rate-limit bucket and the brief sentence that states it. The numbers are read from the sentence.
  const RATE_ROWS: Record<Extract<Bucket, "apply_origin" | "apply_clash_origin" | "upload_origin">, string> = {
    apply_origin: "Applying MUST be limited to 10 submissions per origin per 60 minutes, with a 60-minute pause when exceeded.",
    apply_clash_origin: "Email or mobile clashes on the application form MUST be limited to 10 per origin per 60 minutes, with a 60-minute pause.",
    upload_origin: "File uploads on the application form MUST be limited to 40 per origin per 60 minutes, with a 60-minute pause.",
  };
  for (const [bucket, sentence] of Object.entries(RATE_ROWS) as [keyof typeof RATE_ROWS, string][]) {
    it(`${bucket}: the sentence is in brief.md and the policy matches its numbers`, () => {
      expect(text).toContain(sentence);
      const [, limit, windowMinutes, block] = /limited to (\d+)(?: \w+)? per origin per (\d+) minutes, with a (\d+)-minute pause/.exec(sentence)!;
      expect(RULES[bucket]).toMatchObject({ limit: Number(limit), windowMinutes: Number(windowMinutes), block: Number(block) });
    });
  }
});
