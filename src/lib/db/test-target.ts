import { lookup } from "node:dns/promises";
import postgres, { type ReservedSql, type Sql, type TransactionSql } from "postgres";

/** Safe, non-secret description of the only SQL target permitted for integration tests. */
export type TestDatabaseTarget = Readonly<{
  host: "localhost" | "127.0.0.1" | "::1";
  port: 5433;
  database: "sakinah_test";
  user: "postgres";
  url: string;
}>;

export type TestProviderTarget = Readonly<{
  projectRef: string;
  url: string;
  publishableKey: string;
  secretKey: string;
  rateLimitHmacSecret: string;
}>;

const LOOPBACK = new Set(["localhost", "127.0.0.1", "::1"]);
const TEST_DB = "sakinah_test";
const BAD = (rule: string): never => { throw new Error(`Test target rejected: ${rule}.`); };

function configured(source: Record<string, string | undefined>, name: string): string {
  const value = source[name]?.trim();
  if (!value) return BAD(`${name} missing`);
  if (/YOUR_|GENERATE_|REPLACE_ME|CHANGEME/i.test(value)) return BAD(`${name} placeholder`);
  return value;
}

function parseDbUrl(raw: string): URL {
  let url: URL;
  try { url = new URL(raw); } catch { return BAD("database URL malformed"); }
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") return BAD("database URL scheme");
  if (url.username !== "postgres") return BAD("database login role");
  if (url.password.length === 0) return BAD("database password missing");
  if (url.hostname.includes("%") || !LOOPBACK.has(url.hostname)) return BAD("database host is not approved loopback");
  if (url.port !== "5433") return BAD("database port is not 5433");
  if (url.pathname !== "/sakinah_test") return BAD("database name is not sakinah_test");
  if (url.search || url.hash) return BAD("database URL options are forbidden");
  if (url.href.includes("@") && url.username.includes("%")) return BAD("database login encoding");
  return url;
}

function identity(url: URL): { host: string; port: string; database: string } {
  return {
    host: LOOPBACK.has(url.hostname) ? "loopback" : url.hostname.toLowerCase(),
    port: url.port || "5432",
    database: url.pathname.slice(1),
  };
}

/** Validate before a postgres client is constructed. Errors contain rule names only, never input values. */
export function validateTestDatabaseTarget(source: Record<string, string | undefined>): TestDatabaseTarget {
  const raw = configured(source, "SAKINAH_TEST_DATABASE_URL");
  const candidate = parseDbUrl(raw);
  for (const name of ["DATABASE_URL", "DATABASE_DIRECT_URL"] as const) {
    const prod = source[name]?.trim();
    if (!prod) continue;
    let parsed: URL;
    try { parsed = new URL(prod); } catch { return BAD(`${name} cannot be safely compared`); }
    const a = identity(candidate), b = identity(parsed);
    if (a.host === b.host && (a.port === b.port || a.database === b.database)) return BAD("test target resembles a production target");
  }
  return Object.freeze({
    host: candidate.hostname as TestDatabaseTarget["host"],
    port: 5433,
    database: TEST_DB,
    user: "postgres",
    // Credentials stay in memory and are passed only to the driver.
    url: candidate.toString(),
  });
}

/** DNS preflight: localhost must resolve exclusively to loopback before client construction. */
export async function validateLocalResolution(target: TestDatabaseTarget, resolver = lookup): Promise<void> {
  if (target.host !== "localhost") return;
  let addresses: Array<{ address: string }>;
  try { addresses = await resolver("localhost", { all: true }); } catch { return BAD("localhost resolution failed"); }
  if (addresses.length === 0 || addresses.some(({ address }) => address !== "127.0.0.1" && address !== "::1")) {
    return BAD("localhost resolved outside loopback");
  }
}

/** Resolve localhost once and pin this validated connection to the returned loopback address. */
export async function pinTestDatabaseTarget(target: TestDatabaseTarget): Promise<TestDatabaseTarget> {
  if (target.host !== "localhost") return target;
  let addresses: Array<{ address: string }>;
  try { addresses = await lookup("localhost", { all: true }); } catch { return BAD("localhost resolution failed"); }
  if (addresses.length === 0 || addresses.some(({ address }) => address !== "127.0.0.1" && address !== "::1")) return BAD("localhost resolved outside loopback");
  const parsed = new URL(target.url);
  parsed.hostname = addresses.find(({ address }) => address === "127.0.0.1")?.address ?? addresses[0].address;
  return Object.freeze({ ...target, host: parsed.hostname as TestDatabaseTarget["host"], url: parsed.toString() });
}

/** Test Auth/Storage configuration gate. It performs no network request and constructs no provider client. */
export function validateTestProviderTarget(source: Record<string, string | undefined>): TestProviderTarget {
  const projectRef = configured(source, "SAKINAH_TEST_SUPABASE_PROJECT_REF");
  if (!/^[a-z0-9]{20}$/.test(projectRef)) return BAD("test provider project reference is malformed");
  const url = configured(source, "SAKINAH_TEST_SUPABASE_URL");
  const publishableKey = configured(source, "SAKINAH_TEST_SUPABASE_PUBLISHABLE_KEY");
  const secretKey = configured(source, "SAKINAH_TEST_SUPABASE_SECRET_KEY");
  const rateLimitHmacSecret = configured(source, "SAKINAH_TEST_RATE_LIMIT_HMAC_SECRET");
  let parsed: URL;
  try { parsed = new URL(url); } catch { return BAD("test provider URL malformed"); }
  if (parsed.protocol !== "https:" || parsed.hostname !== `${projectRef}.supabase.co` || parsed.pathname !== "/" || parsed.search || parsed.hash) {
    return BAD("test provider URL is not one Supabase project origin");
  }
  if (publishableKey === secretKey) return BAD("test provider keys are not distinct");
  if (rateLimitHmacSecret.length < 32) return BAD("test rate-limit secret is too short");
  const productionPairs = [["SUPABASE_URL", url], ["SUPABASE_PUBLISHABLE_KEY", publishableKey], ["SUPABASE_SECRET_KEY", secretKey]] as const;
  for (const [name, testValue] of productionPairs) {
    if (source[name]?.trim() === testValue) return BAD("test and production provider configuration is mixed");
  }
  const productionUrl = source.SUPABASE_URL?.trim();
  if (productionUrl) {
    let production: URL;
    try { production = new URL(productionUrl); } catch { return BAD("production provider URL cannot be safely compared"); }
    if (production.hostname.toLowerCase() === parsed.hostname.toLowerCase()) return BAD("test provider project matches production");
  }
  return Object.freeze({ projectRef, url: parsed.origin, publishableKey, secretKey, rateLimitHmacSecret });
}

/** Complete preflight used by launchers: nothing may construct a client before this returns. */
export function validateTestRunConfiguration(source: Record<string, string | undefined>) {
  const database = validateTestDatabaseTarget(source);
  const providers = validateTestProviderTarget(source);
  const transport = source.EMAIL_TRANSPORT?.trim();
  if (transport !== "dev-file") return BAD("test mail transport must be dev-file");
  if (source.RESEND_API_KEY?.trim()) return BAD("external mail credentials are forbidden in tests");
  return Object.freeze({ database, providers, mailboxDirectory: source.SAKINAH_TEST_MAILBOX_DIRECTORY?.trim() || "" });
}

type IdentityQueryClient = Pick<Sql, "unsafe"> | Pick<ReservedSql, "unsafe"> | Pick<TransactionSql, "unsafe"> | {
  <T extends Record<string, unknown>>(strings: TemplateStringsArray, ...values: unknown[]): PromiseLike<T[]>;
};

/** Read-only identity proof. Call before any DDL/DML, on every physical connection. */
export async function inspectTestDatabaseIdentity(sql: IdentityQueryClient) {
  const query = `select current_database() as database_name, host(inet_server_addr()) as server_address,
    inet_server_port() as server_port, current_user as current_role, session_user as session_role,
    current_setting('server_version_num')::int as version_num,
    (select n.nspname from pg_extension e join pg_namespace n on n.oid=e.extnamespace where e.extname='btree_gist') as btree_gist_schema`;
  type IdentityRow = {
    database_name: string; server_address: string | null; server_port: number; current_role: string; session_role: string; version_num: number;
    btree_gist_schema: string | null;
  };
  const rows = "unsafe" in sql
    ? await sql.unsafe<IdentityRow[]>(query)
    : await sql<IdentityRow[]>`select current_database() as database_name, host(inet_server_addr()) as server_address,
      inet_server_port() as server_port, current_user as current_role, session_user as session_role,
      current_setting('server_version_num')::int as version_num,
      (select n.nspname from pg_extension e join pg_namespace n on n.oid=e.extnamespace where e.extname='btree_gist') as btree_gist_schema`;
  const row = rows[0];
  if (!row) return BAD("database identity query returned no row");
  if (row.database_name !== TEST_DB) return BAD("connected database is not sakinah_test");
  if (row.server_port !== 5433 || !row.server_address || !LOOPBACK.has(row.server_address)) return BAD("connected server address or port mismatch");
  if (row.current_role !== "postgres" || row.session_role !== "postgres") return BAD("connected login role mismatch");
  if (!row.btree_gist_schema) return BAD("btree_gist is not installed");
  if (row.version_num < 150000) return BAD("PostgreSQL lacks column-specific SET NULL support");
  return Object.freeze({ database: row.database_name, address: row.server_address, port: row.server_port, role: row.session_role, versionNum: row.version_num, extensionSchema: row.btree_gist_schema });
}

/** Opens a fresh, identity-checked connection and pins it to this run's two schemas. */
export async function connectTestDatabase(source: Record<string, string | undefined> = process.env) {
  const target = await pinTestDatabaseTarget(validateTestDatabaseTarget(source));
  const appSchema = source.SAKINAH_TEST_APP_SCHEMA?.trim() ?? "";
  const authSchema = source.SAKINAH_TEST_AUTH_SCHEMA?.trim() ?? "";
  if (!/^sakinah_app_[a-f0-9]{16}$/.test(appSchema) || !/^sakinah_auth_[a-f0-9]{16}$/.test(authSchema)) return BAD("run-owned SQL schemas are missing");
  const sql = postgres(target.url, { max: 1, idle_timeout: false, max_lifetime: false, prepare: false, connect_timeout: 5, onnotice: () => {}, connection: { search_path: `"${appSchema}","${authSchema}",public` } });
  try {
    const identity = await inspectTestDatabaseIdentity(sql);
    if (identity.extensionSchema !== "public" && !/^[a-z_][a-z0-9_]*$/.test(identity.extensionSchema)) return BAD("extension schema identifier invalid");
    await sql.unsafe(`SET search_path TO "${appSchema}", "${authSchema}", "${identity.extensionSchema}", public`);
    return sql;
  } catch (error) {
    await sql.end({ timeout: 2 }).catch(() => {});
    if (error instanceof Error && error.message.startsWith("Test target rejected:")) throw error;
    return BAD("database connection or identity inspection failed");
  }
}
