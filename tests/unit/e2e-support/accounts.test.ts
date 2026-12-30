import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  TEST_DOMAIN,
  TEST_PREFIX,
  missingAuthEnv,
  randomMobile,
  randomPassword,
  randomTestEmail,
  testFixtureTime,
} from "../../e2e/support/accounts";
import { linkIn } from "../../e2e/support/mailbox";
import { loadTestEnv } from "../../e2e/support/accounts";
import { signInResult } from "../../e2e/support/session";
import globalTeardown from "../../e2e/support/global-teardown";
import { now, setTestInstant, setTestOffset } from "@/lib/auth/clock";

const { createClient, postgresConstructor } = vi.hoisted(() => ({ createClient: vi.fn(), postgresConstructor: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient }));
vi.mock("@supabase/ssr", () => ({ createServerClient: vi.fn() }));
vi.mock("postgres", () => ({ default: postgresConstructor }));

describe("e2e test account helpers", () => {
  it("Stage 5 seeds account/session fixtures from the exact frozen instant and clears it for ordinary runs", () => {
    const instant = new Date("2026-10-29T16:00:00Z");
    try {
      expect(setTestInstant(instant)).toBe(true);
      expect(testFixtureTime(now())).toEqual(instant);
      const copy = testFixtureTime(instant); copy.setUTCFullYear(2020);
      expect(now()).toEqual(instant);
      expect(() => testFixtureTime(new Date(NaN))).toThrow("Invalid test fixture instant");
    } finally { setTestOffset(0); }
    expect(Math.abs(testFixtureTime().getTime()-Date.now())).toBeLessThan(100);
  });
  beforeAll(() => { loadTestEnv(); });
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
      SAKINAH_TEST_SUPABASE_PROJECT_REF: "abcdefghijklmnopqrst",
      SAKINAH_TEST_SUPABASE_URL: "https://example.invalid",
      SAKINAH_TEST_SUPABASE_PUBLISHABLE_KEY: "publishable",
      SAKINAH_TEST_SUPABASE_SECRET_KEY: "YOUR_SECRET_KEY",
      SAKINAH_TEST_DATABASE_URL: "",
      SAKINAH_TEST_APP_SCHEMA: "sakinah_app_0123456789abcdef",
      SAKINAH_TEST_AUTH_SCHEMA: "sakinah_auth_0123456789abcdef",
      SAKINAH_TEST_RUN_LEDGER: ".test-runs/run.jsonl",
      APP_BASE_URL: "http://localhost:3000",
      SAKINAH_TEST_RATE_LIMIT_HMAC_SECRET: "GENERATE_ME",
    });
    expect(missing).toEqual(["SAKINAH_TEST_SUPABASE_SECRET_KEY", "SAKINAH_TEST_DATABASE_URL", "SAKINAH_TEST_RATE_LIMIT_HMAC_SECRET"]);
  });

  it("is complete only for the approved local SQL, separate hosted provider and local mail configuration", () => {
    const filled = {
      SAKINAH_TEST_SUPABASE_PROJECT_REF: "abcdefghijklmnopqrst",
      SAKINAH_TEST_SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
      SAKINAH_TEST_SUPABASE_PUBLISHABLE_KEY: "publishable",
      SAKINAH_TEST_SUPABASE_SECRET_KEY: "secret",
      SAKINAH_TEST_DATABASE_URL: "postgresql://postgres:secret@localhost:5433/sakinah_test",
      SAKINAH_TEST_APP_SCHEMA: "sakinah_app_0123456789abcdef",
      SAKINAH_TEST_AUTH_SCHEMA: "sakinah_auth_0123456789abcdef",
      SAKINAH_TEST_RUN_LEDGER: ".test-runs/run.jsonl",
      APP_BASE_URL: "http://localhost:3000",
      SAKINAH_TEST_RATE_LIMIT_HMAC_SECRET: "s".repeat(40),
      EMAIL_TRANSPORT: "dev-file",
    };
    expect(missingAuthEnv(filled)).toEqual([]);
  });

  it("finds the link in the plain-text copy of an email", () => {
    expect(linkIn({ text: "Open: http://localhost:3000/en/confirm-email?token=abc_DEF-1 \nThanks" })).toBe(
      "http://localhost:3000/en/confirm-email?token=abc_DEF-1",
    );
    expect(() => linkIn({ text: "no link here" })).toThrow();
  });

  it("rejects a direct session helper call before creating a provider client when test config is missing", async () => {
    const names = ["SAKINAH_TEST_SUPABASE_URL", "SAKINAH_TEST_SUPABASE_PUBLISHABLE_KEY", "SAKINAH_TEST_SUPABASE_SECRET_KEY", "SAKINAH_TEST_RATE_LIMIT_HMAC_SECRET"] as const;
    const saved = names.map((name) => [name, process.env[name]] as const);
    for (const name of names) delete process.env[name];
    createClient.mockClear();
    postgresConstructor.mockClear();
    try {
      await expect(signInResult("test@example.test", "password-value")).rejects.toThrow("SAKINAH_TEST_SUPABASE_URL missing");
      expect(createClient).not.toHaveBeenCalled();
    } finally {
      for (const [name, value] of saved) if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  });

  it("teardown with no successful setup receipt creates no client and makes no connection", async () => {
    const saved = process.env.SAKINAH_TEST_RUN_LEDGER;
    delete process.env.SAKINAH_TEST_RUN_LEDGER;
    createClient.mockClear();
    try {
      await globalTeardown();
      expect(createClient).not.toHaveBeenCalled();
      expect(postgresConstructor).not.toHaveBeenCalled();
    } finally {
      if (saved === undefined) delete process.env.SAKINAH_TEST_RUN_LEDGER;
      else process.env.SAKINAH_TEST_RUN_LEDGER = saved;
    }
  });
});
