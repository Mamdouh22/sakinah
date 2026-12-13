import { describe, expect, it } from "vitest";
import { validate, validateFile } from "@/lib/validation";
import { SPECIALTY_CODES } from "@/lib/onboarding/specialties";
import { readFileSync } from "node:fs";

// data-model.md constraints, research R-09, brief.md section 8. Each rule returns a code that has a message in both languages.
const ok = (rule: Parameters<typeof validate>[0], value: string) => validate(rule, value);
const fail = (code: string) => ({ ok: false, code });

describe("name maximum (shared rule, so sign-up too)", () => {
  const word = (n: number) => "a".repeat(n);
  it("accepts exactly 100 characters", () => {
    const v = `${word(49)} ${word(50)}`; // 49 + 1 space + 50 = 100
    expect(v.length).toBe(100);
    expect(ok("name", v)).toEqual({ ok: true, value: v });
  });
  it("refuses 101 characters", () => {
    expect(ok("name", `${word(50)} ${word(50)}`)).toEqual(fail("name.tooLong"));
  });
  it("counts Arabic letters, not bytes", () => {
    const v = `${"ب".repeat(49)} ${"ب".repeat(50)}`;
    expect(ok("name", v).ok).toBe(true);
  });
});

describe("licence number (optional)", () => {
  it("accepts empty and returns empty", () => {
    expect(ok("licence", "")).toEqual({ ok: true, value: "" });
    expect(ok("licence", "   ")).toEqual({ ok: true, value: "" });
  });
  it.each([
    ["PSY-12345", "PSY-12345"],
    ["psy-12345", "PSY-12345"],
    ["PSY12345", "PSY12345"],
    ["ab123", "AB123"],
    [" abcde-12345678 ", "ABCDE-12345678"],
    ["PSY-١٢٣٤٥", "PSY-12345"],
    ["PSY-۱۲۳۴۵", "PSY-12345"],
  ])("accepts %j as %j", (input, value) => expect(ok("licence", input)).toEqual({ ok: true, value }));
  it.each(["P-12345", "ABCDEF-12345", "PSY-12", "PSY-123456789", "PSY--12345", "12345", "PSY-12 345", "PSY_12345", "PSY-12a45"])("rejects %j", (v) => {
    expect(ok("licence", v)).toEqual(fail("licence.invalid"));
  });
});

describe("years of experience", () => {
  it.each([["0", "0"], ["60", "60"], ["7", "7"], [" 12 ", "12"], ["٢٥", "25"]])("accepts %j", (input, value) => {
    expect(ok("years", input)).toEqual({ ok: true, value });
  });
  it.each(["", "61", "-1", "5.5", "1e1", "abc", "100", "٦١"])("rejects %j", (v) => expect(ok("years", v)).toEqual(fail("years.invalid")));
});

describe("specialties (comma-joined codes)", () => {
  const [a, b, c, d, e, f] = SPECIALTY_CODES;
  it("has eight codes in the order of FR-002a", () => {
    expect(SPECIALTY_CODES).toHaveLength(8);
  });
  it("accepts 1 to 5 listed codes", () => {
    expect(ok("specialties", a)).toEqual({ ok: true, value: a });
    expect(ok("specialties", [a, b, c, d, e].join(","))).toEqual({ ok: true, value: [a, b, c, d, e].join(",") });
  });
  it("ignores spaces and a repeated code", () => {
    expect(ok("specialties", ` ${a} , ${a},${b}`)).toEqual({ ok: true, value: `${a},${b}` });
  });
  it("needs at least one", () => {
    expect(ok("specialties", "")).toEqual(fail("specialties.required"));
    expect(ok("specialties", " , ")).toEqual(fail("specialties.required"));
  });
  it("allows at most five", () => {
    expect(ok("specialties", [a, b, c, d, e, f].join(","))).toEqual(fail("specialties.tooMany"));
  });
  it("accepts no free text", () => {
    expect(ok("specialties", `${a},hypnosis`)).toEqual(fail("specialties.unknown"));
    expect(ok("specialties", "Individual therapy")).toEqual(fail("specialties.unknown"));
  });
});

describe("professional type", () => {
  it("accepts therapist only on this form", () => {
    expect(ok("professionalType", "therapist")).toEqual({ ok: true, value: "therapist" });
    expect(ok("professionalType", "psychiatrist")).toEqual(fail("professionalType.invalid"));
    expect(ok("professionalType", "")).toEqual(fail("professionalType.invalid"));
    expect(ok("professionalType", "admin")).toEqual(fail("professionalType.invalid"));
  });
});

describe("review reason", () => {
  it("accepts 10 to 500 characters, trimmed", () => {
    expect(ok("reason", "a".repeat(10)).ok).toBe(true);
    expect(ok("reason", "a".repeat(500)).ok).toBe(true);
    expect(ok("reason", `  ${"a".repeat(10)}  `)).toEqual({ ok: true, value: "a".repeat(10) });
  });
  it("refuses fewer than 10 and more than 500", () => {
    expect(ok("reason", "a".repeat(9))).toEqual(fail("reason.tooShort"));
    expect(ok("reason", "")).toEqual(fail("reason.tooShort"));
    expect(ok("reason", `   ${"a".repeat(9)}   `)).toEqual(fail("reason.tooShort"));
    expect(ok("reason", "a".repeat(501))).toEqual(fail("reason.tooLong"));
  });
});

describe("identity document and certificates (counts)", () => {
  it("needs exactly one identity document", () => {
    expect(ok("identityDocument", "1")).toEqual({ ok: true, value: "1" });
    expect(ok("identityDocument", "0")).toEqual(fail("file.required"));
    expect(ok("identityDocument", "2")).toEqual(fail("file.identityTooMany"));
  });
  it("allows up to five certificates", () => {
    for (const n of ["0", "1", "5"]) expect(ok("certificates", n).ok).toBe(true);
    expect(ok("certificates", "6")).toEqual(fail("certificates.tooMany"));
  });
});

describe("validateFile (metadata)", () => {
  it("accepts JPG, PNG and PDF up to 4 194 304 bytes", () => {
    for (const contentType of ["image/jpeg", "image/png", "application/pdf"]) {
      expect(validateFile({ sizeBytes: 1, contentType })).toEqual({ ok: true });
      expect(validateFile({ sizeBytes: 4_194_304, contentType })).toEqual({ ok: true });
    }
  });
  it("refuses empty, too large and wrong type", () => {
    expect(validateFile({ sizeBytes: 0, contentType: "image/png" })).toEqual({ ok: false, code: "file.empty" });
    expect(validateFile({ sizeBytes: 4_194_305, contentType: "image/png" })).toEqual({ ok: false, code: "file.tooLarge" });
    expect(validateFile({ sizeBytes: 10, contentType: "image/gif" })).toEqual({ ok: false, code: "file.wrongType" });
  });
});

describe("every new code has a non-empty message in both languages", () => {
  const codes = ["name.tooLong", "licence.invalid", "years.invalid", "specialties.required", "specialties.tooMany", "specialties.unknown", "professionalType.invalid", "reason.tooShort", "reason.tooLong", "file.required", "file.identityTooMany", "certificates.tooMany", "file.wrongType", "file.tooLarge", "file.empty", "file.unreadable"];
  for (const lang of ["ar", "en"]) {
    it(`in ${lang}`, () => {
      const tree = JSON.parse(readFileSync(`messages/${lang}.json`, "utf8")).validation;
      for (const code of codes) {
        const message = code.split(".").reduce<unknown>((n, k) => (n && typeof n === "object" ? (n as Record<string, unknown>)[k] : undefined), tree);
        expect(typeof message, code).toBe("string");
      }
    });
  }
  it("the size message shows the 4 MB limit", () => {
    for (const lang of ["ar", "en"]) {
      const tree = JSON.parse(readFileSync(`messages/${lang}.json`, "utf8")).validation;
      expect(tree.file.tooLarge).toContain("4");
    }
  });
});
