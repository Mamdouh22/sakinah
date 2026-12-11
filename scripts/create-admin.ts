// Creates the single launch admin (research R-10, owner-setup step 12). The OWNER runs this by hand, once:
//   npm run admin:create -- --name "Full Name" --email you@example.com --mobile 01XXXXXXXXX
// The password is asked for at a hidden prompt. It is never an argument, never echoed, never written anywhere.
// It reads SUPABASE_URL, SUPABASE_SECRET_KEY and DATABASE_DIRECT_URL from .env.local and prints none of them.
// Nothing under src/ imports this file, no route calls it, and no form field can set a role.
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { findProfileByEmail, findProfileByMobile, uniqueViolation } from "../src/lib/auth/accounts";
import type { AppDb } from "../src/lib/db/types";
import * as schema from "../src/lib/db/schema";
import { passwordConfirm, validate } from "../src/lib/validation";

export type AdminAuth = {
  /** Creates the user already confirmed. `exists` means Supabase already knows that email. */
  createConfirmedUser(email: string, password: string): Promise<{ ok: true; id: string } | { ok: false; reason: "exists" | "failed" }>;
  deleteUser(id: string): Promise<void>;
};

export type CreateAdminInput = { name: string; email: string; mobile: string; password: string };
export type AdminField = "name" | "email" | "mobile" | "password";

export type CreateAdminResult =
  | { ok: true; id: string; email: string }
  | { ok: false; code: "adminExists" }
  | { ok: false; code: "invalid"; fields: AdminField[] }
  | { ok: false; code: "emailTaken" | "mobileTaken" | "failed" };

/**
 * The core. Everything it needs from outside is passed in, so the unit test runs it against an in-process database
 * and a fake auth service. Order: refuse when any admin exists, validate with the shared module, check clashes,
 * create the confirmed user, insert the `admin` profile (and remove the user again if that insert fails).
 */
export async function createAdmin(deps: { db: AppDb; auth: AdminAuth; now?: () => Date }, input: CreateAdminInput): Promise<CreateAdminResult> {
  const { db, auth } = deps;
  const now = deps.now ?? (() => new Date());

  const existing = await db.select({ id: schema.profiles.id }).from(schema.profiles).where(eq(schema.profiles.role, "admin")).limit(1);
  if (existing.length > 0) return { ok: false, code: "adminExists" };

  const bad: AdminField[] = [];
  const check = (rule: "name" | "email" | "mobile" | "password", field: AdminField, value: string): string | null => {
    const result = validate(rule, value);
    if (result.ok) return result.value;
    bad.push(field);
    return null;
  };
  const name = check("name", "name", input.name);
  const email = check("email", "email", input.email)?.toLowerCase() ?? null;
  const mobile = check("mobile", "mobile", input.mobile);
  // The password is normalised like every other password (FR-003a); the value returned is the normalised one.
  const password = check("password", "password", input.password);
  if (bad.length > 0 || !name || !email || !mobile || !password) return { ok: false, code: "invalid", fields: bad };

  if (await findProfileByEmail(db, email)) return { ok: false, code: "emailTaken" };
  if (await findProfileByMobile(db, mobile)) return { ok: false, code: "mobileTaken" };

  const created = await auth.createConfirmedUser(email, password);
  if (!created.ok) return { ok: false, code: created.reason === "exists" ? "emailTaken" : "failed" };

  try {
    await db.insert(schema.profiles).values({
      id: created.id,
      fullName: name,
      email,
      mobile,
      role: "admin",
      preferredLanguage: "ar",
      termsAcceptedAt: now(),
    });
  } catch (error) {
    await auth.deleteUser(created.id);
    const constraint = uniqueViolation(error);
    if (constraint === null) return { ok: false, code: "failed" };
    return { ok: false, code: constraint.includes("mobile") ? "mobileTaken" : constraint.includes("email") ? "emailTaken" : "failed" };
  }
  return { ok: true, id: created.id, email };
}

/** The password checks used before anything is created: the two entries must match (the normalised rule runs in the core). */
export function passwordsMatch(first: string, second: string): boolean {
  return passwordConfirm(first, second).ok;
}

const MESSAGES: Record<string, string> = {
  adminExists: "An admin account already exists. Nothing was created. This script makes only the first one.",
  emailTaken: "That email is already registered. Nothing was created.",
  mobileTaken: "That mobile number is already registered. Nothing was created.",
  failed: "Something went wrong and nothing was created. Check .env.local and try again.",
};

const FIELD_NAMES: Record<AdminField, string> = {
  name: "--name (at least two words, letters only)",
  email: "--email (a valid email address)",
  mobile: "--mobile (an Egyptian mobile number such as 01012345678)",
  password: "the password (at least 8 characters, with a letter and a digit)",
};

/** Reads a line from the keyboard without showing it. Refuses when there is no real keyboard (a pipe or a file). */
function askHidden(prompt: string): Promise<string> {
  return new Promise((done, fail) => {
    const input = process.stdin;
    if (!input.isTTY) return fail(new Error("The password must be typed at the keyboard. It cannot be piped in or passed as an argument."));
    process.stdout.write(prompt);
    let value = "";
    input.setRawMode(true);
    input.resume();
    input.setEncoding("utf8");
    const finish = (error?: Error) => {
      input.setRawMode(false);
      input.pause();
      input.removeListener("data", onData);
      process.stdout.write("\n");
      if (error) fail(error);
      else done(value);
    };
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === "\r" || char === "\n") return finish();
        if (char === "\u0003") return finish(new Error("Cancelled. Nothing was created."));
        if (char === "\u007f" || char === "\b") value = [...value].slice(0, -1).join("");
        else if (char >= " ") value += char;
      }
    };
    input.on("data", onData);
  });
}

/** Removes any secret from text before it is printed. */
function scrub(text: string, secrets: string[]): string {
  return secrets.filter(Boolean).reduce((out, secret) => out.split(secret).join("[REDACTED]"), text);
}

async function main(): Promise<void> {
  try {
    process.loadEnvFile(resolve(process.cwd(), ".env.local"));
  } catch {
    // No .env.local: the check below says what is missing.
  }

  let values: { name?: string; email?: string; mobile?: string };
  try {
    ({ values } = parseArgs({ options: { name: { type: "string" }, email: { type: "string" }, mobile: { type: "string" } }, strict: true }));
  } catch {
    console.error('Use exactly: npm run admin:create -- --name "Full Name" --email you@example.com --mobile 01XXXXXXXXX');
    console.error("The password is not an argument. It is asked for, hidden, after you press Enter.");
    process.exitCode = 1;
    return;
  }
  if (!values.name || !values.email || !values.mobile) {
    console.error('All three are required: --name "Full Name" --email you@example.com --mobile 01XXXXXXXXX');
    process.exitCode = 1;
    return;
  }

  const url = process.env.SUPABASE_URL ?? "";
  const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";
  const dbUrl = process.env.DATABASE_DIRECT_URL ?? "";
  const missing = [
    ["SUPABASE_URL", url],
    ["SUPABASE_SECRET_KEY", secretKey],
    ["DATABASE_DIRECT_URL", dbUrl],
  ].filter(([, v]) => !v || /YOUR_|GENERATE_/.test(v));
  if (missing.length > 0) {
    console.error(`Missing or still a placeholder in .env.local: ${missing.map(([n]) => n).join(", ")}.`);
    process.exitCode = 1;
    return;
  }
  const secrets = [url, secretKey, dbUrl];

  let password: string;
  try {
    password = await askHidden("Password (hidden): ");
    const again = await askHidden("Type it again: ");
    if (!passwordsMatch(password, again)) {
      console.error("The two passwords do not match. Nothing was created.");
      process.exitCode = 1;
      return;
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not read the password.");
    process.exitCode = 1;
    return;
  }

  const sqlClient = postgres(dbUrl, { max: 1, prepare: false, onnotice: () => {} });
  const admin = createClient(url, secretKey, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
  try {
    const db = drizzle(sqlClient, { schema }) as unknown as AppDb;
    const auth: AdminAuth = {
      async createConfirmedUser(email, pw) {
        const { data, error } = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true });
        if (error || !data.user) return { ok: false, reason: error?.code === "email_exists" ? "exists" : "failed" };
        return { ok: true, id: data.user.id };
      },
      async deleteUser(id) {
        await admin.auth.admin.deleteUser(id);
      },
    };
    const result = await createAdmin({ db, auth }, { name: values.name, email: values.email, mobile: values.mobile, password });
    if (result.ok) {
      console.log(`Done. The admin account for ${result.email} was created and is already confirmed.`);
      console.log("Next: run npm run dev, open /admin, and sign in with that email and your password.");
    } else if (result.code === "invalid") {
      console.error("Nothing was created. Please fix:");
      for (const field of result.fields) console.error(`  - ${FIELD_NAMES[field]}`);
      process.exitCode = 1;
    } else {
      console.error(MESSAGES[result.code]);
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(`Failed: ${scrub(error instanceof Error ? error.message : "unknown error", secrets)}`);
    process.exitCode = 1;
  } finally {
    await sqlClient.end({ timeout: 5 });
  }
}

// Run only when started from the command line, not when the unit test imports the core.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}
