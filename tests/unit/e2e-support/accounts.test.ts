import { describe, expect, it } from "vitest";
import {
  TEST_DOMAIN,
  TEST_PREFIX,
  missingAuthEnv,
  randomMobile,
  randomPassword,
  randomTestEmail,
} from "../../e2e/support/accounts";
import { linkIn } from "../../e2e/support/mailbox";

describe("e2e test account helpers", () => {
  it("makes a different password every time, with letters and digits and at least 8 characters", () => {
    const a = randomPassword();
    const b = randomPassword();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(8);
    expect(a).toMatch(/[A-Za-z]/);
    expect(a).toMatch(/[0-9]/);
  });

  it("makes a mobile the database check accepts", () => {
    for (let i = 0; i < 50; i++) expect(randomMobile()).toMatch(/^\+201[0125][0-9]{8}$/);
  });

  it("makes emails of the exact shape the cleanup deletes", () => {
    for (const role of ["client", "applicant", "rejected", "professional", "admin"] as const) {
      const email = randomTestEmail(role);
      expect(email.startsWith(`${TEST_PREFIX}${role}-`)).toBe(true);
      expect(email.endsWith(TEST_DOMAIN)).toBe(true);
    }
  });

  it("names missing or placeholder variables and never shows a value", () => {
    const missing = missingAuthEnv({
      SUPABASE_URL: "https://example.invalid",
      SUPABASE_SECRET_KEY: "YOUR_SECRET_KEY",
      DATABASE_DIRECT_URL: "",
      APP_BASE_URL: "http://localhost:3000",
      RATE_LIMIT_HMAC_SECRET: "GENERATE_ME",
    });
    expect(missing).toEqual(["SUPABASE_SECRET_KEY", "DATABASE_DIRECT_URL", "RATE_LIMIT_HMAC_SECRET"]);
  });

  it("is complete when everything is filled in", () => {
    const filled = {
      SUPABASE_URL: "https://a.example",
      SUPABASE_SECRET_KEY: "k",
      DATABASE_DIRECT_URL: "postgres://x",
      APP_BASE_URL: "http://localhost:3000",
      RATE_LIMIT_HMAC_SECRET: "s",
    };
    expect(missingAuthEnv(filled)).toEqual([]);
  });

  it("finds the link in the plain-text copy of an email", () => {
    expect(linkIn({ text: "Open: http://localhost:3000/en/confirm-email?token=abc_DEF-1 \nThanks" })).toBe(
      "http://localhost:3000/en/confirm-email?token=abc_DEF-1",
    );
    expect(() => linkIn({ text: "no link here" })).toThrow();
  });
});
