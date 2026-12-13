import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";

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

/** Every test email starts with this and ends with TEST_DOMAIN. The cleanup deletes only emails of exactly this shape. */
export const TEST_PREFIX = "e2e-";
export const TEST_DOMAIN = "@example.test";

const REQUIRED_NAMES = [
  "SUPABASE_URL",
  "SUPABASE_SECRET_KEY",
  "DATABASE_DIRECT_URL",
  "APP_BASE_URL",
  "RATE_LIMIT_HMAC_SECRET",
] as const;

let envLoaded = false;

/** Reads .env.local into process.env (silently, nothing is printed). A missing file is fine. */
export function loadTestEnv(): void {
  if (envLoaded) return;
  envLoaded = true;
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
  return REQUIRED_NAMES.filter((name) => !isUsable(source[name]));
}

/** True only when every variable the auth tests need is filled in. */
export function authEnvIsComplete(): boolean {
  loadTestEnv();
  return missingAuthEnv().length === 0;
}

/** The message a skipped test shows. Names only, no values. */
export function authSkipReason(): string {
  loadTestEnv();
  const missing = missingAuthEnv();
  return missing.length === 0
    ? ""
    : `Skipped: .env.local is incomplete (${missing.join(", ")}). Fill it in as owner-setup.md describes to run this test.`;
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
  return createClient(process.env.SUPABASE_URL ?? "", process.env.SUPABASE_SECRET_KEY ?? "", {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}

function database() {
  return postgres(process.env.DATABASE_DIRECT_URL ?? "", { max: 1, prepare: false, onnotice: () => {} });
}

/** Creates one account (confirmed unless told otherwise) with its profile row. Throws if the environment is incomplete. */
export async function createTestAccount(
  role: TestRole,
  options: { fullName?: string; language?: "ar" | "en"; /** Default true. False leaves the email unconfirmed, like a fresh sign-up. */ confirmed?: boolean; /** Default: a random one. */ password?: string } = {},
): Promise<TestAccount> {
  if (!authEnvIsComplete()) throw new Error(authSkipReason());

  const account: Omit<TestAccount, "id"> = {
    email: randomTestEmail(role),
    mobile: randomMobile(),
    password: options.password ?? randomPassword(),
    role,
  };

  // A dropped connection to the project is retried a few times; any other error is final.
  let result = await adminApi().auth.admin.createUser({ email: account.email, password: account.password, email_confirm: options.confirmed ?? true });
  for (let attempt = 1; attempt < 4 && result.error && /fetch failed|ETIMEDOUT|ECONNRESET|network/i.test(result.error.message); attempt++) {
    await new Promise((done) => setTimeout(done, 1500 * attempt));
    result = await adminApi().auth.admin.createUser({ email: account.email, password: account.password, email_confirm: options.confirmed ?? true });
  }
  const { data, error } = result;
  if (error || !data.user) throw new Error(`Could not create the ${role} test account (${error?.message ?? "no user returned"}).`);
  const id = data.user.id;

  const sql = database();
  try {
    await sql`
      insert into public.profiles (id, full_name, email, mobile, role, preferred_language, terms_accepted_at)
      values (${id}, ${options.fullName ?? "Test Account"}, ${account.email}, ${account.mobile}, ${role}, ${options.language ?? "ar"}, now())
    `;
  } catch (e) {
    // Do not leave a half-made account behind.
    await adminApi().auth.admin.deleteUser(id);
    throw new Error(`Could not create the profile of the ${role} test account (${e instanceof Error ? e.message : "unknown error"}).`);
  } finally {
    await sql.end({ timeout: 5 });
  }

  const full: TestAccount = { ...account, id };
  created.push(full);
  return full;
}

/** Removes the review decisions an account made or received, so its profile can be deleted (a decision restricts its admin's profile). */
async function removeDecisionsOf(accountId: string): Promise<void> {
  const sql = database();
  try {
    // An approval points at its decision, so a professional account row goes before the decision it came from (Stage 5).
    await sql`delete from public.professional_accounts where approval_decision_id in (
      select id from public.review_decisions where decided_by = ${accountId}
        or application_id in (select id from public.professional_applications where account_id = ${accountId}))`;
    await sql`delete from public.review_decisions where decided_by = ${accountId}
      or application_id in (select id from public.professional_applications where account_id = ${accountId})`;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** Deletes one test account. Deleting the auth user removes the profile, tokens and sessions by cascade. */
export async function deleteTestAccount(account: Pick<TestAccount, "id" | "email">): Promise<void> {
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

/**
 * Deletes every test account in the project, whoever made it (also leftovers of a crashed run). Used by the global
 * teardown. Does nothing when the environment is incomplete. Matches only the exact test email shape.
 */
export async function deleteAllTestAccounts(): Promise<number> {
  if (!authEnvIsComplete()) return 0;
  const sql = database();
  try {
    // A decision keeps its admin's profile in place (restrict), so the test decisions go first; an approval points at its
    // decision, so the professional account rows of those decisions go before them.
    await sql`delete from public.professional_accounts where approval_decision_id in (
      select id from public.review_decisions where decided_by in (select id from public.profiles where email like ${`${TEST_PREFIX}%${TEST_DOMAIN}`})
        or application_id in (select a.id from public.professional_applications a join public.profiles p on p.id = a.account_id where p.email like ${`${TEST_PREFIX}%${TEST_DOMAIN}`}))`;
    await sql`delete from public.review_decisions where decided_by in (select id from public.profiles where email like ${`${TEST_PREFIX}%${TEST_DOMAIN}`})
      or application_id in (select a.id from public.professional_applications a join public.profiles p on p.id = a.account_id where p.email like ${`${TEST_PREFIX}%${TEST_DOMAIN}`})`;
    const rows = await sql<{ id: string }[]>`
      delete from auth.users
      where email like ${`${TEST_PREFIX}%${TEST_DOMAIN}`}
      returning id
    `;
    return rows.length;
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
  const sql = database();
  try {
    await sql`delete from public.rate_limits where bucket in ('signup_origin', 'signup_clash_origin', 'confirm_target')`;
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
  const sql = database();
  try {
    await sql`delete from public.rate_limits where bucket in ('signin_identifier', 'signin_origin')`;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** Writes the `app_sessions` row the guards look for, for a browser session built by tests/e2e/support/session.ts. */
export async function seedAppSession(id: string, accountId: string, keepSignedIn = false): Promise<void> {
  if (!authEnvIsComplete()) return;
  const sql = database();
  try {
    await sql`
      insert into public.app_sessions (id, account_id, keep_signed_in, created_at, last_seen_at)
      values (${id}, ${accountId}, ${keepSignedIn}, now(), now())
      on conflict (id) do nothing
    `;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** Makes every open session of an account look idle for `hours` (moves `last_seen_at` back), without touching the test clock. */
export async function ageSessions(accountId: string, hours: number): Promise<void> {
  if (!authEnvIsComplete()) return;
  const sql = database();
  try {
    await sql`
      update public.app_sessions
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
  const sql = database();
  try {
    const rows = await sql<{ revoked_at: Date | null; keep_signed_in: boolean }[]>`select revoked_at, keep_signed_in from public.app_sessions where account_id = ${accountId}`;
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
  const sql = database();
  try {
    await sql`delete from public.rate_limits where bucket in ('reset_identifier', 'reset_origin')`;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** The role stored for an email, or null when there is no such profile. Test emails only. */
export async function profileRoleByEmail(email: string): Promise<TestRole | null> {
  if (!authEnvIsComplete()) return null;
  if (!email.startsWith(TEST_PREFIX) || !email.endsWith(TEST_DOMAIN)) throw new Error("Refusing to read a profile that is not a test account.");
  const sql = database();
  try {
    const rows = await sql<{ role: TestRole }[]>`select role from public.profiles where email = ${email}`;
    return rows[0]?.role ?? null;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** Clears the apply and upload counters (slice 003) so tests from one address do not pause each other. */
export async function clearApplyLimits(): Promise<void> {
  if (!authEnvIsComplete()) return;
  const sql = database();
  try {
    await sql`delete from public.rate_limits where bucket in ('apply_origin', 'apply_clash_origin', 'upload_origin', 'signup_origin', 'signup_clash_origin', 'confirm_target')`;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

export type ApplicationState = { role: TestRole; status: string; reviewable: boolean; versions: number; documents: { kind: string; contentType: string }[] };

/** The application stored for a test account's email, or null when there is none. Test emails only. */
export async function applicationStateByEmail(email: string): Promise<ApplicationState | null> {
  if (!authEnvIsComplete()) return null;
  if (!email.startsWith(TEST_PREFIX) || !email.endsWith(TEST_DOMAIN)) throw new Error("Refusing to read an application that is not a test account's.");
  const sql = database();
  try {
    const rows = await sql<{ id: string; role: TestRole; status: string; reviewable_at: Date | null }[]>`
      select a.id, p.role, a.status, a.reviewable_at
      from public.profiles p join public.professional_applications a on a.account_id = p.id
      where p.email = ${email} order by a.created_at desc limit 1`;
    if (!rows[0]) return null;
    const versions = await sql<{ n: number }[]>`select count(*)::int as n from public.application_versions where application_id = ${rows[0].id}`;
    const documents = await sql<{ kind: string; content_type: string }[]>`select kind, content_type from public.application_documents where application_id = ${rows[0].id} order by kind`;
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
  const sql = database();
  try {
    const reviewable = options.status === "awaiting_email" ? null : new Date();
    await sql`insert into public.professional_applications (id, account_id, professional_type, status, current_version, reviewable_at)
      values (${applicationId}, ${account.id}, 'therapist', ${options.status}, 1, ${reviewable})`;
    await sql`insert into public.application_versions (application_id, version_no, full_name, years_of_experience, specialty_codes, licence_number, terms_accepted_at, submitted_at)
      values (${applicationId}, 1, ${options.fullName ?? "Mona Ali"}, 7, ${["individual_therapy", "trauma_ptsd"]}, 'PSY-12345', now(), now())`;
    const files = [{ id: identityId, kind: "identity" }, ...certificateIds.map((id) => ({ id, kind: "certificate" }))];
    for (const file of files) {
      const path = `applications/${applicationId}/${file.id}`;
      const { error } = await adminApi().storage.from("application-documents").upload(path, SEED_JPG, { contentType: "image/jpeg", upsert: false });
      if (error) throw new Error(`Could not store a test document (${error.message}).`);
      await sql`insert into public.application_documents (id, application_id, kind, storage_path, content_type, size_bytes, added_in_version)
        values (${file.id}, ${applicationId}, ${file.kind}::document_kind, ${path}, 'image/jpeg', ${SEED_JPG.length}, 1)`;
    }
    if (options.message && (options.status === "needs_info" || options.status === "rejected")) {
      // A decision needs an admin who decided it. The admin account is a test account too and is removed with the others.
      const admin = await createTestAccount("admin", { fullName: "Review Admin" });
      await sql`insert into public.review_decisions (application_id, version_no, decision, reason, identity_check, decided_by, decided_at)
        values (${applicationId}, 1, ${options.status === "rejected" ? "reject" : "needs_info"}::review_decision, ${options.message}, true, ${admin.id}, now())`;
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
  return { applicationId, identityId, certificateIds };
}
