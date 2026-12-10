import { describe, expect, it } from "vitest";
import { displayMobile, normaliseMobile, validate } from "@/lib/validation";

const ok = (rule: Parameters<typeof validate>[0], value: string) => validate(rule, value);

describe("required (Validation rule.name required)", () => {
  it("passes non-empty text and returns it trimmed", () => {
    expect(ok("required", "  سكينة ")).toEqual({ ok: true, value: "سكينة" });
  });
  it("fails empty and whitespace-only values", () => {
    expect(ok("required", "")).toEqual({ ok: false, code: "required" });
    expect(ok("required", "   \n\t")).toEqual({ ok: false, code: "required" });
  });
});

describe("email (Validation rule.name email)", () => {
  it("accepts a normal address and trims it", () => {
    expect(ok("email", " name@example.com ")).toEqual({ ok: true, value: "name@example.com" });
    expect(ok("email", "first.last+tag@mail.example.co.uk").ok).toBe(true);
  });
  it.each(["", "name", "name@", "@example.com", "name@example", "name@@example.com", "a b@example.com", "name@exa mple.com", "name@.com", "name@example.", "name@example..com"])(
    "rejects %j",
    (v) => expect(ok("email", v)).toEqual({ ok: false, code: "email.invalid" }),
  );
});

describe("mobile (Validation rule.name mobile)", () => {
  it.each(["01012345678", "01112345678", "01212345678", "01512345678"])("accepts the local form %s", (v) => {
    expect(ok("mobile", v)).toEqual({ ok: true, value: `+20${v.slice(1)}` });
  });
  it("accepts +20 with the leading 0 dropped", () => {
    expect(ok("mobile", "+201012345678")).toEqual({ ok: true, value: "+201012345678" });
    expect(ok("mobile", "+201512345678")).toEqual({ ok: true, value: "+201512345678" });
  });
  it("converts Arabic-Indic and Persian digits first", () => {
    expect(ok("mobile", "٠١٠١٢٣٤٥٦٧٨")).toEqual({ ok: true, value: "+201012345678" });
    expect(ok("mobile", "+٢٠١٠١٢٣٤٥٦٧٨")).toEqual({ ok: true, value: "+201012345678" });
    expect(ok("mobile", "۰۱۰۱۲۳۴۵۶۷۸")).toEqual({ ok: true, value: "+201012345678" });
  });
  it("ignores spaces and hyphens between digits", () => {
    expect(ok("mobile", "010 1234 5678")).toEqual({ ok: true, value: "+201012345678" });
    expect(ok("mobile", "+20 10-1234-5678")).toEqual({ ok: true, value: "+201012345678" });
  });
  it.each([
    ["013 prefix", "01312345678"],
    ["014 prefix", "01412345678"],
    ["016 prefix", "01612345678"],
    ["0020 prefix", "00201012345678"],
    ["201 without plus", "201012345678"],
    ["too short", "0101234567"],
    ["too long", "010123456789"],
    ["letters", "0101234567a"],
    ["empty", ""],
    ["+20 with the 0 kept", "+2001012345678"],
    ["another country code", "+441012345678"],
    ["plus in the middle", "010+12345678"],
  ])("rejects %s", (_name, v) => expect(ok("mobile", v)).toEqual({ ok: false, code: "mobile.invalid" }));
});

describe("normaliseMobile and displayMobile", () => {
  it("is the single normalised form for every spelling of the same number", () => {
    const forms = ["01012345678", "+201012345678", "٠١٠١٢٣٤٥٦٧٨", "010 1234 5678", "+٢٠١٠١٢٣٤٥٦٧٨"];
    for (const f of forms) expect(normaliseMobile(f)).toBe("+201012345678");
  });
  it("returns null for anything that is not a mobile number", () => {
    for (const f of ["", "name@example.com", "00201012345678", "01312345678"]) expect(normaliseMobile(f)).toBeNull();
  });
  it("displays the local 01XXXXXXXXX form", () => {
    expect(displayMobile("+201012345678")).toBe("01012345678");
    expect(displayMobile(normaliseMobile("+201512345678")!)).toBe("01512345678");
  });
  it("round-trips: display of the normalised value normalises to the same value", () => {
    const n = normaliseMobile("٠١١١٢٣٤٥٦٧٨")!;
    expect(normaliseMobile(displayMobile(n))).toBe(n);
  });
});

describe("loginIdentifier (Validation rule.name loginIdentifier)", () => {
  it("accepts an email and returns it trimmed", () => {
    expect(ok("loginIdentifier", " name@example.com ")).toEqual({ ok: true, value: "name@example.com" });
  });
  it("accepts a mobile and returns the normalised form", () => {
    expect(ok("loginIdentifier", "01012345678")).toEqual({ ok: true, value: "+201012345678" });
    expect(ok("loginIdentifier", "+٢٠١٠١٢٣٤٥٦٧٨")).toEqual({ ok: true, value: "+201012345678" });
  });
  it.each(["", "name", "name@", "01312345678", "0101234567", "hello world"])("rejects %j", (v) => {
    expect(ok("loginIdentifier", v)).toEqual({ ok: false, code: "loginIdentifier.invalid" });
  });
});

describe("password (Validation rule.name password)", () => {
  it("accepts 8 or more characters with a letter and a digit, unchanged", () => {
    expect(ok("password", "abcdefg1")).toEqual({ ok: true, value: "abcdefg1" });
    expect(ok("password", " pass word 12 ")).toEqual({ ok: true, value: " pass word 12 " });
    expect(ok("password", "كلمةالمرور1").ok).toBe(true);
  });
  it("fails short passwords first", () => {
    expect(ok("password", "")).toEqual({ ok: false, code: "password.tooShort" });
    expect(ok("password", "abc123")).toEqual({ ok: false, code: "password.tooShort" });
    expect(ok("password", "abcdef1")).toEqual({ ok: false, code: "password.tooShort" });
  });
  it("fails when a letter or a digit is missing", () => {
    expect(ok("password", "abcdefgh")).toEqual({ ok: false, code: "password.needsLetterAndDigit" });
    expect(ok("password", "12345678")).toEqual({ ok: false, code: "password.needsLetterAndDigit" });
    expect(ok("password", "!!!!!!!!")).toEqual({ ok: false, code: "password.needsLetterAndDigit" });
  });
});
