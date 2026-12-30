import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Research R-02 and R-07, FR-004, SC-006. Each role value can be written in one named place, and a decision is never
 * deleted by application code. This extends the scan in tests/unit/auth/roles.test.ts (which lists the files that may
 * write a profile) by saying which function may write which value.
 */
const root = process.cwd();

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(tsx?|mjs|js|jsx)$/.test(name)) out.push(full);
  }
  return out;
}
const srcFiles = () => walk(join(root, "src")).map((file) => ({ path: relative(root, file).split("\\").join("/"), text: readFileSync(file, "utf8") }));
const mutatesProfiles = (text: string) => /(?:insert|update|upsert)\(\s*profiles\s*\)|(?:into|update)\s+(?:public\.)?profiles\b/i.test(text);

/** Which role values may appear as `role: "<value>"` in which file. A file not named here may not write the value. */
const ONLY_WRITER: Record<string, string[]> = {
  professional: ["src/lib/onboarding/applications-repo.ts"], // approveApplication
  rejected: ["src/lib/onboarding/applications-repo.ts"], // the reject function
  applicant: ["src/lib/onboarding/applications-repo.ts"], // the apply and reapply cores' transactions
};

/** Names of the functions that may write each value, inside applications-repo.ts. */
const FUNCTION_FOR: Record<string, RegExp> = {
  professional: /^approveApplication$/,
  rejected: /^rejectApplication$/,
  applicant: /^(createApplicantApplication|createFirstApplication|reapplyApplication|createReapplication|submitApplication)$/,
};

function enclosingFunction(lines: string[], index: number): string | null {
  for (let i = index; i >= 0; i--) {
    const m = /^\s*(?:export\s+)?(?:async\s+)?function\s+(\w+)/.exec(lines[i]);
    if (m) return m[1];
  }
  return null;
}

describe("role values are written in named places only", () => {
  it("distinguishes profile mutations from read-only eligibility role metadata", () => {
    expect(mutatesProfiles('const eligibility = { professional: { role: "professional" } }')).toBe(false);
    for (const text of ['db.update(profiles).set({ role: "professional" })', 'db.insert(profiles).values({ role: "admin" })', 'UPDATE profiles SET role = $1']) expect(mutatesProfiles(text)).toBe(true);
  });
  for (const value of Object.keys(ONLY_WRITER)) {
    it(`"${value}" is written only in ${ONLY_WRITER[value].join(", ")}`, () => {
      const pattern = new RegExp(`\\brole\\s*[:=]\\s*["'\`]${value}["'\`]`);
      const writers = srcFiles().filter((f) => mutatesProfiles(f.text) && pattern.test(f.text));
      for (const file of writers) {
        // Other code may read or compare the value (for example a guard); only an assignment of it is a write.
        expect(ONLY_WRITER[value], `${file.path} writes the role "${value}"`).toContain(file.path);
      }
    });

    it(`"${value}" is written only inside its own function of the repository`, () => {
      const path = "src/lib/onboarding/applications-repo.ts";
      if (!existsSync(join(root, path))) return; // Stage 3 creates the file; the check then applies
      const lines = readFileSync(join(root, path), "utf8").split("\n");
      const pattern = new RegExp(`\\brole\\s*[:=]\\s*["'\`]${value}["'\`]`);
      lines.forEach((line, index) => {
        if (!pattern.test(line)) return;
        const fn = enclosingFunction(lines, index);
        expect(fn, `line ${index + 1}`).toMatch(FUNCTION_FOR[value]);
      });
    });
  }

  it("no page, component or action sets a role from a request field", () => {
    const hits = srcFiles()
      .filter((f) => /\brole\s*:\s*(?:formData|input|body|data|params|searchParams|request)\b/.test(f.text))
      .map((f) => f.path);
    expect(hits).toEqual([]);
  });
});

describe("decisions are never deleted by application code (R-07)", () => {
  it("has no delete of review_decisions in src/", () => {
    const hits = srcFiles()
      .filter((f) => /delete\(\s*reviewDecisions\s*\)|delete\s+from\s+(?:public\.)?"?review_decisions"?/i.test(f.text))
      .map((f) => f.path);
    expect(hits).toEqual([]);
  });

  it("has no update of review_decisions in src/", () => {
    const hits = srcFiles()
      .filter((f) => /update\(\s*reviewDecisions\s*\)|update\s+(?:public\.)?"?review_decisions"?\s+set/i.test(f.text))
      .map((f) => f.path);
    expect(hits).toEqual([]);
  });
});
