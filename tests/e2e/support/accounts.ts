import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { resolve, dirname } from "node:path";
import { appendFile, mkdir, readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { connectTestDatabase, validateTestProviderTarget, validateTestRunConfiguration } from "../../../src/lib/db/test-target";

/**
 * End-to-end test accounts (tasks.md T038). Created with the Supabase secret key, already confirmed, with an email
 * ending in @example.test. The password is generated at random for each account, kept in memory only, and never
 * written to a file, a log or a report. Every account made here is deleted again.
 *
 * Nothing here runs unless .env.local is complete (authEnvIsComplete), so e2e runs that do not touch auth are unaffected.
 */

/** `applicant` and `rejected` have no public screen that creates them, so the profile row is written directly here. */
export type TestRole = "client" | "applicant" | "rejected" | "professional" | "admin";

export type TestAccount = {
  id: string;
  email: string;
  mobile: string;
  /** In memory only. Never log it or write it anywhere. */
  password: string;
  role: TestRole;
};

/** An injected fixture/session instant is copied, never replaced by database now(). */
export function testFixtureTime(instant = new Date()): Date {
  if (!(instant instanceof Date) || !Number.isFinite(instant.getTime())) throw new Error("Invalid test fixture instant.");
  return new Date(instant.getTime());
}

/** Every test email starts with this and ends with TEST_DOMAIN. The cleanup deletes only emails of exactly this shape. */
export const TEST_PREFIX = "e2e-";
export const TEST_DOMAIN = "@example.test";

const REQUIRED_NAMES = [
  "SAKINAH_TEST_SUPABASE_PROJECT_REF",
  "SAKINAH_TEST_SUPABASE_URL",
  "SAKINAH_TEST_SUPABASE_PUBLISHABLE_KEY",
  "SAKINAH_TEST_SUPABASE_SECRET_KEY",
  "SAKINAH_TEST_DATABASE_URL",
  "SAKINAH_TEST_APP_SCHEMA",
  "SAKINAH_TEST_AUTH_SCHEMA",
  "SAKINAH_TEST_RUN_LEDGER",
  "APP_BASE_URL",
  "SAKINAH_TEST_RATE_LIMIT_HMAC_SECRET",
] as const;

let envLoaded = false;

/** Reads .env.local into process.env (silently, nothing is printed). A missing file is fine. */
export function loadTestEnv(): void {
  if (envLoaded) return;
  envLoaded = true;
  // Playwright already loaded .env.local before creating its unique run schemas and ledger. Re-reading it in a
  // worker can replace those run-scoped values with stale local configuration and detach the worker from setup.
  if (process.env.SAKINAH_TEST_PREFLIGHT_PASSED === "1" || process.env.TEST_WORKER_INDEX !== undefined) return;
  try {
    process.loadEnvFile(resolve(process.cwd(), ".env.local"));
  } catch {
    // No .env.local: authEnvIsComplete() will say false.
  }
}

function isUsable(value: string | undefined): boolean {
  const v = (value ?? "").trim();
  return v !== "" && !v.includes("YOUR_") && !v.startsWith("GENERATE_");
}

/** Names (never values) of the variables that are missing or still placeholders. */
export function missingAuthEnv(source: Record<string, string | undefined> = process.env): string[] {
  const missing = REQUIRED_NAMES.filter((name) => !isUsable(source[name]));
  if (missing.length) return [...missing];
  try { validateTestRunConfiguration({ ...source, EMAIL_TRANSPORT: source.EMAIL_TRANSPORT ?? "dev-file" }); } catch { return ["approved test configuration"]; }
  return [];
}

/** True only when every variable the auth tests need is filled in. */
export function authEnvIsComplete(): boolean {
  loadTestEnv();
  const missing = missingAuthEnv();
  if (missing.length) throw new Error(`Test setup rejected: missing or invalid ${missing.join(", ")}.`);
  return true;
}

/** The message a skipped test shows. Names only, no values. */
export function authSkipReason(): string {
  loadTestEnv();
  const missing = missingAuthEnv();
  return missing.length === 0 ? "" : `Test setup rejected: missing or invalid ${missing.join(", ")}.`;
}

/** Eight or more characters, letters and digits (brief section 8). A new one every call. */
export function randomPassword(): string {
  return `Tt${randomBytes(9).toString("hex")}`;
}

/** A normalised Egyptian mobile: +201, then 0, 1, 2 or 5, then eight digits. */
export function randomMobile(): string {
  const second = ["0", "1", "2", "5"][randomInt(4)];
  let digits = "";
  for (let i = 0; i < 8; i++) digits += String(randomInt(10));
  return `+201${second}${digits}`;
}

export function randomTestEmail(role: TestRole): string {
  return `${TEST_PREFIX}${role}-${randomBytes(6).toString("hex")}${TEST_DOMAIN}`;
}

const created: TestAccount[] = [];

function adminApi() {
  const providers = validateTestProviderTarget(process.env);
  return createClient(providers.url, providers.secretKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}

function database() {
  return connectTestDatabase(process.env);
}

function runAuthSchema(): string {
  const schema = process.env.SAKINAH_TEST_AUTH_SCHEMA?.trim() ?? "";
  if (!/^sakinah_auth_[a-f0-9]{16}$/.test(schema)) {
    throw new Error("Test setup rejected: run-owned auth schema is missing or invalid.");
  }
  return schema;
}

async function preflightRunAuthSchema(sql: Awaited<ReturnType<typeof database>>, authSchema: string): Promise<void> {
  let setupSchemaMatches = false;
  let schemaPresent = false;
  let usersRelationPresent = false;
  let querySucceeded = false;
  try {
    const ledger = runLedgerPath();
    const records = ledger ? (await readFile(ledger, "utf8")).split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line) as { kind?: unknown; authSchema?: unknown }) : [];
    const setup = records.find((record) => record.kind === "setup");
    setupSchemaMatches = setup?.authSchema === authSchema;
  } catch {
    setupSchemaMatches = false;
  }
  try {
    const rows = await sql<{ schema_present: boolean; users_relation_present: boolean }[]>`
      select
        exists (select 1 from pg_catalog.pg_namespace n where n.nspname = ${authSchema}) as schema_present,
        exists (
          select 1 from pg_catalog.pg_namespace n
          join pg_catalog.pg_class c on c.relnamespace = n.oid
          where n.nspname = ${authSchema} and c.relname = 'users' and c.relkind = 'r'
        ) as users_relation_present
    `;
    querySucceeded = rows.length === 1;
    schemaPresent = rows[0]?.schema_present === true;
    usersRelationPresent = rows[0]?.users_relation_present === true;
  } catch {
    querySucceeded = false;
  }
  console.info(`testAuthPreflight setupSchemaMatches=${setupSchemaMatches} querySucceeded=${querySucceeded} schemaPresent=${schemaPresent} usersRelationPresent=${usersRelationPresent}`);
  if (!setupSchemaMatches || !querySucceeded || !schemaPresent || !usersRelationPresent) {
    throw new Error("Test setup rejected: run-owned auth users preflight failed.");
  }
}

const runLedgerPath = () => process.env.SAKINAH_TEST_RUN_LEDGER ?? "";
async function recordRunOwned(kind: "account" | "account_removed" | "storage", value: string): Promise<void> {
  const file = runLedgerPath();
  if (!file) throw new Error("Test setup rejected: run ownership ledger missing.");
  try {
    await mkdir(dirname(file), { recursive: true });
    await appendFile(file, `${JSON.stringify({ kind, value })}\n`, "utf8");
  } catch {
    throw new Error("Test setup rejected: run ownership could not be recorded.");
  }
}

function localWriteFailure(error: unknown, phase: string): string {
  const record = error && typeof error === "object" ? error as Record<string, unknown> : {};
  const sqlstate = typeof record.code === "string" && /^[0-9A-Z]{5}$/.test(record.code) ? record.code : "";
  const constraint = typeof record.constraint_name === "string" && /^[a-z_][a-z0-9_]{0,62}$/i.test(record.constraint_name)
    ? record.constraint_name
    : "none";
  if (sqlstate) return `phase=${phase} SQLSTATE=${sqlstate} constraint=${constraint}`;
  const rawType = error instanceof Error ? error.name : "UnknownError";
  const errorType = new Set(["Error", "PostgresError", "TypeError", "RangeError"]).has(rawType) ? rawType : "UnknownError";
  return `phase=${phase} errorType=${errorType}`;
}

/** Creates one account (confirmed unless told otherwise) with its profile row. Throws if the environment is incomplete. */
export async function createTestAccount(
  role: TestRole,
  options: { fullName?: string; language?: "ar" | "en"; now?: Date; /** Default true. False leaves the email unconfirmed, like a fresh sign-up. */ confirmed?: boolean; /** Default: a random one. */ password?: string } = {},
): Promise<TestAccount> {
  if (!authEnvIsComplete()) throw new Error(authSkipReason());
  const fixtureNow = testFixtureTime(options.now);

  const account: Omit<TestAccount, "id"> = {
    email: randomTestEmail(role),
    mobile: randomMobile(),
    password: options.password ?? randomPassword(),
    role,
  };

  const authSchema = runAuthSchema();
  const sql = await database();
  try {
    await preflightRunAuthSchema(sql, authSchema);

    // A dropped connection to the project is retried a few times; any other error is final.
    let result;
    try {
      result = await adminApi().auth.admin.createUser({ email: account.email, password: account.password, email_confirm: options.confirmed ?? true });
      for (let attempt = 1; attempt < 4 && result.error && /fetch failed|ETIMEDOUT|ECONNRESET|network/i.test(result.error.message); attempt++) {
        await new Promise((done) => setTimeout(done, 1500 * attempt));
        result = await adminApi().auth.admin.createUser({ email: account.email, password: account.password, email_confirm: options.confirmed ?? true });
      }
    } catch {
      throw new Error(`Could not create the ${role} test account (provider request failed).`);
    }
    const { data, error } = result;
    if (error || !data.user) throw new Error(`Could not create the ${role} test account (provider request failed).`);
    const id = data.user.id;
    await recordRunOwned("account", id);

    let phase = "local transaction";
    try {
      await sql.begin(async (tx) => {
        // The FK stand-in table is created by global setup in this exact run-owned auth schema.
        phase = "auth stand-in";
        await tx.unsafe(
          `insert into "${authSchema}"."users" (id, email, email_confirmed_at, created_at) values ($1, $2, $3, $4)`,
          [id, data.user.email ?? account.email, data.user.email_confirmed_at ? fixtureNow : null, fixtureNow],
        );
        phase = "profile/role";
        await tx`
          insert into profiles (id, full_name, email, mobile, role, preferred_language, terms_accepted_at, created_at, updated_at)
          values (${id}, ${options.fullName ?? "Test Account"}, ${account.email}, ${account.mobile}, ${role}::account_role, ${options.language ?? "ar"}, ${fixtureNow}, ${fixtureNow}, ${fixtureNow})
        `;
      });
    } catch (error) {
      const diagnostic = localWriteFailure(error, phase);
      // Do not leave a half-made account behind.
      try {
        const { error: compensationError } = await adminApi().auth.admin.deleteUser(id);
        if (compensationError) throw new Error("provider compensation failed");
        await recordRunOwned("account_removed", id);
      } catch {
        throw new Error(`Could not create the ${role} test account (local write ${diagnostic}; provider compensation failed; run cleanup remains recorded).`);
      }
      throw new Error(`Could not create the ${role} test account (local write ${diagnostic}; provider compensation completed).`);
    }

    const full: TestAccount = { ...account, id };
    created.push(full);
    return full;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** Removes the review decisions an account made or received, so its profile can be deleted (a decision restricts its admin's profile). */
async function removeDecisionsOf(accountId: string): Promise<void> {
  const sql = await database();
  try {
    // An approval points at its decision, so a professional account row goes before the decision it came from (Stage 5).
    await sql`delete from professional_accounts where approval_decision_id in (
      select id from review_decisions where decided_by = ${accountId}
        or application_id in (select id from professional_applications where account_id = ${accountId}))`;
    await sql`delete from review_decisions where decided_by = ${accountId}
      or application_id in (select id from professional_applications where account_id = ${accountId})`;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** Deletes one test account. Deleting the auth user removes the profile, tokens and sessions by cascade. */
export async function deleteTestAccount(account: Pick<TestAccount, "id" | "email">): Promise<void> {
  authEnvIsComplete();
  if (!account.email.startsWith(TEST_PREFIX) || !account.email.endsWith(TEST_DOMAIN)) {
    throw new Error("Refusing to delete an account that is not a test account.");
  }
  await removeDecisionsOf(account.id);
  await adminApi().auth.admin.deleteUser(account.id);
  const index = created.findIndex((a) => a.id === account.id);
  if (index >= 0) created.splice(index, 1);
}

/** Deletes every account created through this module in this process. Call it in afterAll. */
export async function deleteCreatedAccounts(): Promise<void> {
  for (const account of [...created]) await deleteTestAccount(account);
}

/** Verify the exact run-owned FK stand-ins. They are removed by the subsequent verified schema-pair drop,
 * not by cascading a user deletion through immutable booking evidence. */
export async function verifyRunStandIns(sql: Awaited<ReturnType<typeof connectTestDatabase>>, authSchema: string, ids: string[]) {
  if (!/^sakinah_auth_[a-f0-9]{16}$/.test(authSchema) || ids.some((id) => !/^[0-9a-f-]{36}$/i.test(id))) throw new Error("Test cleanup rejected: invalid stand-in scope.");
  const rows = ids.length ? await sql.unsafe(`select id from "${authSchema}"."users" where id = any($1::uuid[])`, [ids]) as { id: string }[] : [];
  if (rows.length !== ids.length || new Set(rows.map((row) => row.id.toLowerCase())).size !== ids.length || rows.some((row) => !ids.some((id) => id.toLowerCase() === row.id.toLowerCase()))) {
    throw new Error("Test cleanup failed: exact local Auth stand-in set did not match run-owned IDs.");
  }
  return rows.length;
}

/** Deletes only provider IDs and storage paths recorded by this Playwright run. Local rows are removed
 * by global teardown's guarded exact schema-pair drop, which also verifies both schemas are gone. */
export async function deleteRunOwnedResources(): Promise<{ providerAccounts: number; localStandIns: number; storageObjects: number }> {
  authEnvIsComplete();
  const ledger = runLedgerPath();
  if (!ledger) throw new Error("Test cleanup rejected: run ownership ledger missing.");
  const records = (await readFile(ledger, "utf8")).split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line) as { kind: string; value: string });
  const owned = records.filter((r) => r.kind === "account" || r.kind === "account_removed" || r.kind === "storage");
  if (owned.some((r) => typeof r.value !== "string" || (r.kind === "storage" ? !/^applications\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/i.test(r.value) : !/^[0-9a-f-]{36}$/i.test(r.value)))) {
    throw new Error("Test cleanup rejected: run ownership ledger contains an invalid resource record.");
  }
  const removed = new Set(owned.filter((r) => r.kind === "account_removed").map((r) => (r.value as string).toLowerCase()));
  const ids = [...new Set(owned.filter((r) => r.kind === "account").map((r) => r.value as string).filter((id) => !removed.has(id.toLowerCase())))];
  const paths = [...new Set(owned.filter((r) => r.kind === "storage").map((r) => r.value as string))];
  if (!ids.length && !paths.length) return { providerAccounts: 0, localStandIns: 0, storageObjects: 0 };
  const authSchema = runAuthSchema();
  const sql = await database();
  try {
    const localStandIns = await verifyRunStandIns(sql, authSchema, ids);
    const admin = ids.length ? adminApi() : null;
    for (const id of ids) {
      const { error } = await admin!.auth.admin.deleteUser(id);
      // Exact run ID only; a prior interrupted teardown may already have removed this disposable provider user.
      if (error && error.status !== 404) throw new Error("Test cleanup failed: run-owned Auth account removal failed.");
    }
    if (paths.length) {
      const { data, error } = await adminApi().storage.from("application-documents").remove(paths);
      if (error) throw new Error("Test cleanup failed: run-owned storage removal failed.");
      const removed = new Set((data ?? []).map((file) => file.name));
      if (removed.size !== paths.length || paths.some((path) => !removed.has(path))) {
        throw new Error("Test cleanup failed: exact run-owned storage set did not match requested paths.");
      }
    }
    return { providerAccounts: ids.length, localStandIns, storageObjects: paths.length };
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/**
 * Clears the sign-up and resend counters (only those buckets) in the development project, so that repeated test runs
 * from one address do not pause each other. Does nothing when the environment is incomplete.
 */
export async function clearSignUpLimits(): Promise<void> {
  if (!authEnvIsComplete()) return;
  const sql = await database();
  try {
    await sql`delete from rate_limits where bucket in ('signup_origin', 'signup_clash_origin', 'confirm_target')`;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/**
 * Clears the sign-in counters (only the two sign-in buckets) in the development project, so that wrong-password tests
 * from one address do not pause each other. Does nothing when the environment is incomplete.
 */
export async function clearSignInLimits(): Promise<void> {
  if (!authEnvIsComplete()) return;
  const sql = await database();
  try {
    await sql`delete from rate_limits where bucket in ('signin_identifier', 'signin_origin')`;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** Writes the `app_sessions` row the guards look for, for a browser session built by tests/e2e/support/session.ts. */
export async function seedAppSession(id: string, accountId: string, keepSignedIn = false, instant?: Date): Promise<void> {
  if (!authEnvIsComplete()) return;
  const fixtureNow = testFixtureTime(instant);
  const sql = await database();
  try {
    await sql`
      insert into app_sessions (id, account_id, keep_signed_in, created_at, last_seen_at)
      values (${id}, ${accountId}, ${keepSignedIn}, ${fixtureNow}, ${fixtureNow})
      on conflict (id) do nothing
    `;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** Makes every open session of an account look idle for `hours` (moves `last_seen_at` back), without touching the test clock. */
export async function ageSessions(accountId: string, hours: number): Promise<void> {
  if (!authEnvIsComplete()) return;
  const sql = await database();
  try {
    await sql`
      update app_sessions
      set last_seen_at = now() - (${hours} * interval '1 hour'), created_at = least(created_at, now() - (${hours} * interval '1 hour'))
      where account_id = ${accountId} and revoked_at is null
    `;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** The state of an account's session rows, for assertions: how many exist and how many are revoked. */
export async function sessionRows(accountId: string): Promise<{ total: number; revoked: number; keepSignedIn: boolean[] }> {
  if (!authEnvIsComplete()) return { total: 0, revoked: 0, keepSignedIn: [] };
  const sql = await database();
  try {
    const rows = await sql<{ revoked_at: Date | null; keep_signed_in: boolean }[]>`select revoked_at, keep_signed_in from app_sessions where account_id = ${accountId}`;
    return { total: rows.length, revoked: rows.filter((r) => r.revoked_at !== null).length, keepSignedIn: rows.map((r) => r.keep_signed_in) };
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/**
 * Clears the password-reset counters (only the two reset buckets) in the development project, so that repeated test
 * runs from one address do not pause each other. Does nothing when the environment is incomplete.
 */
export async function clearResetLimits(): Promise<void> {
  if (!authEnvIsComplete()) return;
  const sql = await database();
  try {
    await sql`delete from rate_limits where bucket in ('reset_identifier', 'reset_origin')`;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** The role stored for an email, or null when there is no such profile. Test emails only. */
export async function profileRoleByEmail(email: string): Promise<TestRole | null> {
  if (!authEnvIsComplete()) return null;
  if (!email.startsWith(TEST_PREFIX) || !email.endsWith(TEST_DOMAIN)) throw new Error("Refusing to read a profile that is not a test account.");
  const sql = await database();
  try {
    const rows = await sql<{ role: TestRole }[]>`select role from profiles where email = ${email}`;
    return rows[0]?.role ?? null;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** Clears the apply and upload counters (slice 003) so tests from one address do not pause each other. */
export async function clearApplyLimits(): Promise<void> {
  if (!authEnvIsComplete()) return;
  const sql = await database();
  try {
    await sql`delete from rate_limits where bucket in ('apply_origin', 'apply_clash_origin', 'upload_origin', 'signup_origin', 'signup_clash_origin', 'confirm_target')`;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

export type ApplicationState = { role: TestRole; status: string; reviewable: boolean; versions: number; documents: { kind: string; contentType: string }[] };

/** The application stored for a test account's email, or null when there is none. Test emails only. */
export async function applicationStateByEmail(email: string): Promise<ApplicationState | null> {
  if (!authEnvIsComplete()) return null;
  if (!email.startsWith(TEST_PREFIX) || !email.endsWith(TEST_DOMAIN)) throw new Error("Refusing to read an application that is not a test account's.");
  const sql = await database();
  try {
    const rows = await sql<{ id: string; role: TestRole; status: string; reviewable_at: Date | null }[]>`
      select a.id, p.role, a.status, a.reviewable_at
      from profiles p join professional_applications a on a.account_id = p.id
      where p.email = ${email} order by a.created_at desc limit 1`;
    if (!rows[0]) return null;
    const versions = await sql<{ n: number }[]>`select count(*)::int as n from application_versions where application_id = ${rows[0].id}`;
    const documents = await sql<{ kind: string; content_type: string }[]>`select kind, content_type from application_documents where application_id = ${rows[0].id} order by kind`;
    return { role: rows[0].role, status: rows[0].status, reviewable: rows[0].reviewable_at !== null, versions: versions[0].n, documents: documents.map((d) => ({ kind: d.kind, contentType: d.content_type })) };
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** The smallest real picture (the server reads the bytes, not the name), used for seeded identity documents. */
const SEED_JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 7)]);

export type SeededApplication = { applicationId: string; identityId: string; certificateIds: string[] };

/**
 * Writes one application for a test account straight into the database, the way the admin screens will later (Stage 5),
 * so the applicant side can be tested alone. The identity document and any certificates get a real stored file, so
 * `/api/documents/<id>` can answer. `message` becomes the admin's decision text for needs_info and rejected. Test accounts only.
 */
export async function seedApplication(
  account: Pick<TestAccount, "id" | "email">,
  options: { status: "awaiting_email" | "under_review" | "needs_info" | "rejected"; message?: string; certificates?: number; fullName?: string },
): Promise<SeededApplication> {
  if (!authEnvIsComplete()) throw new Error(authSkipReason());
  if (!account.email.startsWith(TEST_PREFIX) || !account.email.endsWith(TEST_DOMAIN)) throw new Error("Refusing to seed an application for an account that is not a test account.");
  const applicationId = randomUUID();
  const identityId = randomUUID();
  const certificateIds = Array.from({ length: options.certificates ?? 1 }, () => randomUUID());
  const sql = await database();
  try {
    const reviewable = options.status === "awaiting_email" ? null : new Date();
    await sql`insert into professional_applications (id, account_id, professional_type, status, current_version, reviewable_at)
      values (${applicationId}, ${account.id}, 'therapist', ${options.status}, 1, ${reviewable})`;
    await sql`insert into application_versions (application_id, version_no, full_name, years_of_experience, specialty_codes, licence_number, terms_accepted_at, submitted_at)
      values (${applicationId}, 1, ${options.fullName ?? "Mona Ali"}, 7, ${["individual_therapy", "trauma_ptsd"]}, 'PSY-12345', now(), now())`;
    const files = [{ id: identityId, kind: "identity" }, ...certificateIds.map((id) => ({ id, kind: "certificate" }))];
    for (const file of files) {
      const path = `applications/${applicationId}/${file.id}`;
      const { error } = await adminApi().storage.from("application-documents").upload(path, SEED_JPG, { contentType: "image/jpeg", upsert: false });
      if (error) throw new Error(`Could not store a test document (${error.message}).`);
      await recordRunOwned("storage", path);
      await sql`insert into application_documents (id, application_id, kind, storage_path, content_type, size_bytes, added_in_version)
        values (${file.id}, ${applicationId}, ${file.kind}::document_kind, ${path}, 'image/jpeg', ${SEED_JPG.length}, 1)`;
    }
    if (options.message && (options.status === "needs_info" || options.status === "rejected")) {
      // A decision needs an admin who decided it. The admin account is a test account too and is removed with the others.
      const admin = await createTestAccount("admin", { fullName: "Review Admin" });
      await sql`insert into review_decisions (application_id, version_no, decision, reason, identity_check, decided_by, decided_at)
        values (${applicationId}, 1, ${options.status === "rejected" ? "reject" : "needs_info"}::review_decision, ${options.message}, true, ${admin.id}, now())`;
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
  return { applicationId, identityId, certificateIds };
}
