import "server-only";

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
  };
}

let cached: Env | undefined;

/** The checked environment of this process. Read lazily so a build that never touches auth does not need it. */
export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
