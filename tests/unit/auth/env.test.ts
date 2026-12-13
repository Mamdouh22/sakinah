import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EnvError, isPlaceholder, parseEnv, requireEnvValue } from "@/lib/env";

// Made-up values only. None of them is a real key.
const good = {
  APP_BASE_URL: "http://localhost:3000/",
  SUPABASE_URL: "https://abcdefgh.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "pub-test-value",
  SUPABASE_SECRET_KEY: "secret-test-value",
  DATABASE_URL: "postgresql://u:pw-test@host:6543/postgres",
  DATABASE_DIRECT_URL: "postgresql://u:pw-test@host:5432/postgres",
  RATE_LIMIT_HMAC_SECRET: "a".repeat(64),
  EMAIL_TRANSPORT: "dev-file",
  RESEND_API_KEY: "",
  EMAIL_FROM: "",
};

function errorOf(source: Record<string, string | undefined>): EnvError {
  try {
    parseEnv(source);
  } catch (error) {
    return error as EnvError;
  }
  throw new Error("expected parseEnv to throw");
}

describe("parseEnv", () => {
  it("accepts a full development setup with empty Resend values", () => {
    const env = parseEnv(good);
    expect(env.EMAIL_TRANSPORT).toBe("dev-file");
    expect(env.APP_BASE_URL).toBe("http://localhost:3000");
  });

  it("names every missing variable and never a value", () => {
    const error = errorOf({ ...good, SUPABASE_URL: undefined, DATABASE_URL: " " });
    expect(error).toBeInstanceOf(EnvError);
    expect(error.missing).toEqual(["SUPABASE_URL", "DATABASE_URL"]);
    expect(error.message).toContain("SUPABASE_URL");
    for (const value of Object.values(good).filter((v) => v.length > 8)) {
      expect(error.message).not.toContain(value);
    }
  });

  it("treats the .env.example forms as placeholders", () => {
    expect(isPlaceholder("YOUR_PUBLISHABLE_KEY")).toBe(true);
    expect(isPlaceholder("GENERATE_YOUR_OWN_RANDOM_VALUE")).toBe(true);
    expect(isPlaceholder("https://YOUR_PROJECT_REF.supabase.co")).toBe(true);
    expect(isPlaceholder("postgresql://postgres.YOUR_PROJECT_REF:x@host:5432/postgres")).toBe(true);
    expect(isPlaceholder("a-real-looking-value")).toBe(false);

    const error = errorOf({ ...good, SUPABASE_SECRET_KEY: "YOUR_SECRET_KEY", SUPABASE_URL: "https://YOUR_PROJECT_REF.supabase.co" });
    expect(error.placeholders).toEqual(["SUPABASE_URL", "SUPABASE_SECRET_KEY"]);
    expect(error.message).not.toContain("YOUR_SECRET_KEY");
  });

  it("requires the Resend values only when the transport is resend", () => {
    expect(() => parseEnv({ ...good, EMAIL_TRANSPORT: "dev-file", RESEND_API_KEY: "", EMAIL_FROM: "" })).not.toThrow();
    const error = errorOf({ ...good, EMAIL_TRANSPORT: "resend" });
    expect(error.missing).toEqual(["RESEND_API_KEY", "EMAIL_FROM"]);
    expect(() => parseEnv({ ...good, EMAIL_TRANSPORT: "resend", RESEND_API_KEY: "re-test", EMAIL_FROM: "Sakinah <a@example.test>" })).not.toThrow();
  });

  it("rejects an unknown transport and a base address that is not a web address", () => {
    expect(errorOf({ ...good, EMAIL_TRANSPORT: "smtp" }).invalid).toEqual(["EMAIL_TRANSPORT"]);
    expect(errorOf({ ...good, APP_BASE_URL: "localhost" }).invalid).toEqual(["APP_BASE_URL"]);
  });
});

describe("onboarding variables (slice 003)", () => {
  it("are optional until used: the app starts without them", () => {
    const env = parseEnv(good);
    expect(env.ADMIN_NOTIFICATION_EMAIL).toBe("");
    expect(env.INTERNAL_JOB_SECRET).toBe("");
  });

  it("read a placeholder from .env.example as not set", () => {
    const env = parseEnv({ ...good, ADMIN_NOTIFICATION_EMAIL: "YOUR_ADMIN_EMAIL", INTERNAL_JOB_SECRET: "GENERATE_YOUR_OWN_RANDOM_VALUE" });
    expect(env.ADMIN_NOTIFICATION_EMAIL).toBe("");
    expect(env.INTERNAL_JOB_SECRET).toBe("");
  });

  it("are read when set", () => {
    const env = parseEnv({ ...good, ADMIN_NOTIFICATION_EMAIL: "team@example.test", INTERNAL_JOB_SECRET: "b".repeat(64) });
    expect(env.ADMIN_NOTIFICATION_EMAIL).toBe("team@example.test");
    expect(env.INTERNAL_JOB_SECRET).toBe("b".repeat(64));
  });

  it("refuse a malformed admin address and a short secret, naming only the variable", () => {
    const error = errorOf({ ...good, ADMIN_NOTIFICATION_EMAIL: "not-an-email", INTERNAL_JOB_SECRET: "short" });
    expect(error.invalid).toEqual(["ADMIN_NOTIFICATION_EMAIL", "INTERNAL_JOB_SECRET"]);
    expect(error.message).not.toContain("not-an-email");
    expect(error.message).not.toContain("short");
  });

  it("requireEnvValue names the variable when it is empty", () => {
    const env = parseEnv(good);
    expect(() => requireEnvValue(env, "ADMIN_NOTIFICATION_EMAIL")).toThrow(/ADMIN_NOTIFICATION_EMAIL/);
    expect(requireEnvValue(parseEnv({ ...good, ADMIN_NOTIFICATION_EMAIL: "team@example.test" }), "ADMIN_NOTIFICATION_EMAIL")).toBe("team@example.test");
  });
});

describe("no Supabase value is public", () => {
  const root = process.cwd();

  function walk(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full, out);
      else if (/\.(ts|tsx|mjs|js|json|md|css)$/.test(name)) out.push(full);
    }
    return out;
  }

  it("uses no NEXT_PUBLIC_ variable for Supabase in src or .env.example", () => {
    const files = [...walk(join(root, "src")), join(root, ".env.example")];
    const offenders = files.filter((file) => /NEXT_PUBLIC_[A-Z_]*(SUPABASE|ANON|SERVICE_ROLE)/.test(readFileSync(file, "utf8")));
    expect(offenders).toEqual([]);
  });
});
