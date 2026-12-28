import "server-only";
import { validateTestRunConfiguration } from "@/lib/db/test-target";

/**
 * Server-only environment check (research R-12). Every variable is read here, once. When something is missing
 * or still a placeholder, the error names the variable and never contains any value.
 * No NEXT_PUBLIC_ variable is used for Supabase: the browser never talks to Supabase (R-01).
 */

const ALWAYS_REQUIRED = [
  "APP_BASE_URL",
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SECRET_KEY",
  "DATABASE_URL",
  "DATABASE_DIRECT_URL",
  "RATE_LIMIT_HMAC_SECRET",
  "EMAIL_TRANSPORT",
] as const;

const REQUIRED_FOR_RESEND = ["RESEND_API_KEY", "EMAIL_FROM"] as const;

/**
 * Used by the onboarding slice. They are not needed to start the app: the first one is set before the emails of Stage 6
 * and the second before the storage job of Stage 7 (owner-setup.md). A missing or placeholder value reads as an empty
 * string, and the code that needs the value calls `requireEnvValue`, which names the variable and never a value.
 */
export const OPTIONAL_UNTIL_USED = ["ADMIN_NOTIFICATION_EMAIL", "INTERNAL_JOB_SECRET"] as const;

export type EmailTransport = "dev-file" | "resend";

export type Env = {
  APP_BASE_URL: string;
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  SUPABASE_SECRET_KEY: string;
  DATABASE_URL: string;
  DATABASE_DIRECT_URL: string;
  RATE_LIMIT_HMAC_SECRET: string;
  EMAIL_TRANSPORT: EmailTransport;
  RESEND_API_KEY: string;
  EMAIL_FROM: string;
  /** The address that is told about new applications. Empty until set. */
  ADMIN_NOTIFICATION_EMAIL: string;
  /** Protects /api/internal/purge-storage. Empty until set. */
  INTERNAL_JOB_SECRET: string;
  SAKINAH_TEST_MODE: boolean;
  SAKINAH_TEST_MAILBOX_DIRECTORY: string;
  SAKINAH_TEST_APP_SCHEMA: string;
  SAKINAH_TEST_AUTH_SCHEMA: string;
};

/** The error lists variable names only, so it is safe to log or show. */
export class EnvError extends Error {
  readonly missing: string[];
  readonly placeholders: string[];
  readonly invalid: string[];

  constructor(missing: string[], placeholders: string[], invalid: string[]) {
    const parts: string[] = [];
    if (missing.length) parts.push(`missing: ${missing.join(", ")}`);
    if (placeholders.length) parts.push(`still a placeholder: ${placeholders.join(", ")}`);
    if (invalid.length) parts.push(`not valid: ${invalid.join(", ")}`);
    super(`Environment problem (${parts.join("; ")}). Check .env.local against .env.example.`);
    this.name = "EnvError";
    this.missing = missing;
    this.placeholders = placeholders;
    this.invalid = invalid;
  }
}

/** The forms used in .env.example: starts with YOUR_ or GENERATE_, or contains YOUR_. */
export function isPlaceholder(value: string): boolean {
  return value.startsWith("YOUR_") || value.startsWith("GENERATE_") || value.includes("YOUR_");
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** Pure check of a set of variables. Throws EnvError naming what is wrong, never a value. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  if (source.SAKINAH_TEST_MODE === "1") {
    if (source.NODE_ENV === "production" || source.SITE_LAUNCHED === "true") throw new EnvError([], [], ["SAKINAH_TEST_MODE"]);
    const test = validateTestRunConfiguration(source);
    const appBase = (source.APP_BASE_URL ?? "").trim();
    let base: URL;
    try { base = new URL(appBase); } catch { throw new EnvError(["APP_BASE_URL"], [], []); }
    if (base.protocol !== "http:" || !["localhost", "127.0.0.1", "::1"].includes(base.hostname)) throw new EnvError([], [], ["APP_BASE_URL"]);
    return {
      APP_BASE_URL: appBase.replace(/\/+$/, ""),
      SUPABASE_URL: test.providers.url,
      SUPABASE_PUBLISHABLE_KEY: test.providers.publishableKey,
      SUPABASE_SECRET_KEY: test.providers.secretKey,
      DATABASE_URL: test.database.url,
      DATABASE_DIRECT_URL: "",
      RATE_LIMIT_HMAC_SECRET: test.providers.rateLimitHmacSecret,
      EMAIL_TRANSPORT: "dev-file",
      RESEND_API_KEY: "",
      EMAIL_FROM: source.EMAIL_FROM?.trim() ?? "test@example.test",
      ADMIN_NOTIFICATION_EMAIL: "",
      INTERNAL_JOB_SECRET: "",
      SAKINAH_TEST_MODE: true,
      SAKINAH_TEST_MAILBOX_DIRECTORY: test.mailboxDirectory,
      SAKINAH_TEST_APP_SCHEMA: source.SAKINAH_TEST_APP_SCHEMA ?? "",
      SAKINAH_TEST_AUTH_SCHEMA: source.SAKINAH_TEST_AUTH_SCHEMA ?? "",
    };
  }
  const missing: string[] = [];
  const placeholders: string[] = [];
  const invalid: string[] = [];

  const read = (name: string): string => (source[name] ?? "").trim();

  const check = (name: string) => {
    const value = read(name);
    if (!value) missing.push(name);
    else if (isPlaceholder(value)) placeholders.push(name);
  };

  for (const name of ALWAYS_REQUIRED) check(name);

  const transport = read("EMAIL_TRANSPORT");
  if (transport && !isPlaceholder(transport) && transport !== "dev-file" && transport !== "resend") {
    invalid.push("EMAIL_TRANSPORT");
  }
  if (transport === "resend") for (const name of REQUIRED_FOR_RESEND) check(name);

  for (const name of ["APP_BASE_URL", "SUPABASE_URL"] as const) {
    const value = read(name);
    if (value && !isPlaceholder(value) && !isHttpUrl(value)) invalid.push(name);
  }

  const optional = (name: (typeof OPTIONAL_UNTIL_USED)[number]): string => {
    const value = read(name);
    return value && !isPlaceholder(value) ? value : "";
  };
  const adminEmail = optional("ADMIN_NOTIFICATION_EMAIL");
  if (adminEmail && !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(adminEmail)) invalid.push("ADMIN_NOTIFICATION_EMAIL");
  const jobSecret = optional("INTERNAL_JOB_SECRET");
  if (jobSecret && jobSecret.length < 32) invalid.push("INTERNAL_JOB_SECRET");

  if (missing.length || placeholders.length || invalid.length) {
    throw new EnvError(missing, placeholders, invalid);
  }

  return {
    APP_BASE_URL: read("APP_BASE_URL").replace(/\/+$/, ""),
    SUPABASE_URL: read("SUPABASE_URL"),
    SUPABASE_PUBLISHABLE_KEY: read("SUPABASE_PUBLISHABLE_KEY"),
    SUPABASE_SECRET_KEY: read("SUPABASE_SECRET_KEY"),
    DATABASE_URL: read("DATABASE_URL"),
    DATABASE_DIRECT_URL: read("DATABASE_DIRECT_URL"),
    RATE_LIMIT_HMAC_SECRET: read("RATE_LIMIT_HMAC_SECRET"),
    EMAIL_TRANSPORT: transport as EmailTransport,
    RESEND_API_KEY: read("RESEND_API_KEY"),
    EMAIL_FROM: read("EMAIL_FROM"),
    ADMIN_NOTIFICATION_EMAIL: adminEmail,
    INTERNAL_JOB_SECRET: jobSecret,
    SAKINAH_TEST_MODE: false,
    SAKINAH_TEST_MAILBOX_DIRECTORY: "",
    SAKINAH_TEST_APP_SCHEMA: "",
    SAKINAH_TEST_AUTH_SCHEMA: "",
  };
}

/** The value of an optional-until-used variable, or an EnvError naming it. Never includes a value. */
export function requireEnvValue(env: Env, name: (typeof OPTIONAL_UNTIL_USED)[number]): string {
  if (!env[name]) throw new EnvError([name], [], []);
  return env[name];
}

let cached: Env | undefined;

/** The checked environment of this process. Read lazily so a build that never touches auth does not need it. */
export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
