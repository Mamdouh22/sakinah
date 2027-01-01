import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import postgres from "postgres";
import type { WriteProbe } from "@/lib/availability/write-lock";
import { inspectTestDatabaseIdentity, pinTestDatabaseTarget, validateTestDatabaseTarget, type TestDatabaseTarget } from "@/lib/db/test-target";

const root = process.cwd();
const migrationDir = resolve(root, "drizzle");

/** Approved T004 manifest. Hashes make any edit or replacement of an old migration a hard stop. */
export const REVIEWED_MIGRATIONS = Object.freeze([
  { idx: 0, file: "0000_accounts_tables.sql", sha256: "08194a6c17fd064dc695d8e45925bf88ae916f3f49b238cbea04750e06f82fbd" },
  { idx: 1, file: "0001_constraints_rls.sql", sha256: "9f92fea91a95e6579ec68f3ff56af7e3ce64af19f03303310feb439f2981a7a5" },
  { idx: 4, file: "0004_account_status_values.sql", sha256: "73c4f87ae3c57a7b4d92d6036dc8a9c54bd8d4928585c843a08f6cc70da1ee4b" },
  { idx: 5, file: "0005_onboarding_tables.sql", sha256: "8728beb a2fcf7c2718c3c3f99a0f6ba8ae06424a8623a4156150a1fd1c7d810a".replaceAll(" ", "") },
  { idx: 6, file: "0006_onboarding_constraints_rls.sql", sha256: "53cf2fe75577fac730f871b5e7e8c509db09b0754316be0d916dbc1a3bba326e" },
  { idx: 8, file: "0008_availability_tables.sql", sha256: "6b08dd8a8b2f62469d2c0a9c0efdb7c08692bce0396f48f2b08d92d56060e8e7" },
  { idx: 9, file: "0009_availability_constraints_rls.sql", sha256: "d292a54736887d96a2f0381f70738108669d0bd1ac092b7c406b71a4a9f2dd35" },
  { idx: 10, file: "0010_professional_booking_settings.sql", sha256: "0534052764175b1d374e9ade226d33bec05d31875a02c08e086684787bec3279" },
  { idx: 11, file: "0011_bookings.sql", sha256: "81789318db9e2456177c3c038d9aba7fb96c39c0f066ab85b04ad7778e158a42" },
  { idx: 12, file: "0012_booking_attempts_continuations.sql", sha256: "9ecd606dbb7746393d899ba5fac29d4b300221e7eddb0b309f599efb31dfdb2f" },
  { idx: 13, file: "0013_booking_constraints.sql", sha256: "ccf8419bc23d5066ea7bbe12b2a98713af811ac0efb878e626d243de550da39c" },
  { idx: 14, file: "0014_professional_profile.sql", sha256: "2fce507ca13be8e84cf101727858de42c8c54d6dd5c6390530a44df56ac05837" },
  { idx: 15, file: "0015_settings_payment_evidence.sql", sha256: "97f8e6d868a2d73b9342e73e06245d5e8bb1eed1eb75fa2dd6db3fe4a5f4b80b" },
] as const);
export const EXCLUDED_MIGRATIONS = Object.freeze(["0002_cron_jobs.sql", "0003_purge_unconfirmed.sql", "0007_onboarding_cron.sql"]);

/** Current reviewed schema registration. Add future 006 tables only with their owning migration stage. */
export const REVIEWED_APP_TABLES = Object.freeze([
  "account_tokens", "app_sessions", "profiles", "rate_limits",
  "application_documents", "application_versions", "notification_records", "pending_uploads",
  "professional_accounts", "professional_applications", "review_decisions", "storage_deletions",
  "availability_closures", "availability_slots", "weekly_days_off",
  "bookings", "booking_attempts", "booking_continuations",
  "professional_specialties", "professional_career_entries", "professional_handles",
] as const);

export function verifyRunSchemaPair(appSchema: string, authSchema: string): void {
  if (!/^sakinah_app_[a-f0-9]{16}$/.test(appSchema) || authSchema !== `sakinah_auth_${appSchema.slice(-16)}`) {
    throw new Error("Test harness setup failed: run schema pair is invalid.");
  }
}

export type SafePostgresDiagnostic = Readonly<{ sqlstate: string; message: string; detail: string }>;

/** Keep server diagnostics useful while removing every configured value and connection identifier. */
export function sanitizePostgresDiagnostic(error: unknown, source: Record<string, string | undefined> = {}): SafePostgresDiagnostic {
  const record = error && typeof error === "object" ? error as Record<string, unknown> : {};
  const state = typeof record.code === "string" && /^[0-9A-Z]{5}$/.test(record.code) && !["ENOMEM", "EPIPE", "EAIAG"].includes(record.code)
    ? record.code : "none";
  // PostgreSQL detail/context can include entire fixture rows and query text. Keep only the reviewed SQLSTATE.
  void error;
  void source;
  return Object.freeze({ sqlstate: state, message: "database operation failed", detail: "omitted" });
}

export function formatHarnessFailure(phase: string, error: unknown, source: Record<string, string | undefined>, file?: string, statementIndex?: number): string {
  const diagnostic = sanitizePostgresDiagnostic(error, source);
  const location = [file ? `file=${file}` : "", statementIndex ? `statement=${statementIndex}` : ""].filter(Boolean).join("; ");
  return `Test harness setup failed: phase=${phase}${location ? `; ${location}` : ""}; SQLSTATE=${diagnostic.sqlstate}; message=${diagnostic.message}; detail=${diagnostic.detail}`;
}

export async function verifyReviewedManifest(): Promise<void> {
  const journal = JSON.parse(await readFile(resolve(migrationDir, "meta", "_journal.json"), "utf8")) as { entries: { idx: number; tag: string }[] };
  const actual = journal.entries.map((entry) => `${entry.idx}:${entry.tag}.sql`);
  const expected = [
    "0:0000_accounts_tables.sql", "1:0001_constraints_rls.sql", "4:0004_account_status_values.sql", "5:0005_onboarding_tables.sql", "6:0006_onboarding_constraints_rls.sql", "8:0008_availability_tables.sql", "9:0009_availability_constraints_rls.sql", "10:0010_professional_booking_settings.sql", "11:0011_bookings.sql", "12:0012_booking_attempts_continuations.sql", "13:0013_booking_constraints.sql", "14:0014_professional_profile.sql", "15:0015_settings_payment_evidence.sql",
  ];
  if (JSON.stringify(actual) !== JSON.stringify(["0:0000_accounts_tables.sql", "1:0001_constraints_rls.sql", "2:0002_cron_jobs.sql", "3:0003_purge_unconfirmed.sql", "4:0004_account_status_values.sql", "5:0005_onboarding_tables.sql", "6:0006_onboarding_constraints_rls.sql", "7:0007_onboarding_cron.sql", "8:0008_availability_tables.sql", "9:0009_availability_constraints_rls.sql", "10:0010_professional_booking_settings.sql", "11:0011_bookings.sql", "12:0012_booking_attempts_continuations.sql", "13:0013_booking_constraints.sql", "14:0014_professional_profile.sql", "15:0015_settings_payment_evidence.sql"])) throw new Error("Test manifest rejected: journal contents or order changed.");
  if (REVIEWED_MIGRATIONS.map((m) => `${m.idx}:${m.file}`).join("|") !== expected.join("|")) throw new Error("Test manifest rejected: approved manifest changed.");
  for (const migration of REVIEWED_MIGRATIONS) {
    const contents = await readFile(resolve(migrationDir, migration.file));
    if (createHash("sha256").update(contents).digest("hex") !== migration.sha256) throw new Error("Test manifest rejected: reviewed migration digest changed.");
  }
  if (EXCLUDED_MIGRATIONS.some((file) => REVIEWED_MIGRATIONS.some((included) => included.file === file))) throw new Error("Test manifest rejected: service migration included.");
}

/** Identity validation is a hard gate before caller-supplied writes; useful for offline negative proofs. */
export async function withVerifiedTestIdentity<T>(sql: Parameters<typeof inspectTestDatabaseIdentity>[0], write: (identity: Awaited<ReturnType<typeof inspectTestDatabaseIdentity>>) => Promise<T>): Promise<T> {
  const identity = await inspectTestDatabaseIdentity(sql);
  return write(identity);
}

/** Text-only reviewed relocation. It changes schema identifiers and nothing else. */
export function relocateMigrationSql(sql: string, appSchema: string, authSchema: string): string {
  if (!/^sakinah_app_[a-f0-9]{16}$/.test(appSchema) || !/^sakinah_auth_[a-f0-9]{16}$/.test(authSchema)) throw new Error("Test migration rejected: schema identifier invalid.");
  let out = "", publicCount = 0, authCount = 0;
  const skipQuoted = (start: number, quote: string): number => {
    let i = start + quote.length;
    while (i < sql.length) {
      if (sql.startsWith(quote, i)) {
        if (quote === "'" && sql.startsWith("''", i)) { i += 2; continue; }
        return i + quote.length;
      }
      if (sql[i] === "\\" && quote === "'") i += 2;
      else i++;
    }
    throw new Error("Test migration rejected: unterminated SQL string.");
  };
  for (let i = 0; i < sql.length;) {
    if (sql.startsWith("--", i)) {
      const end = sql.indexOf("\n", i);
      const next = end < 0 ? sql.length : end;
      out += sql.slice(i, next); i = next; continue;
    }
    if (sql.startsWith("/*", i)) {
      const end = sql.indexOf("*/", i + 2);
      if (end < 0) throw new Error("Test migration rejected: unterminated SQL comment.");
      out += sql.slice(i, end + 2); i = end + 2; continue;
    }
    if (sql[i] === "$") {
      const tag = sql.slice(i).match(/^\$[a-zA-Z_0-9]*\$/)?.[0];
      if (tag) {
        const end = sql.indexOf(tag, i + tag.length);
        if (end < 0) throw new Error("Test migration rejected: unterminated dollar-quoted body.");
        const next = end + tag.length;
        out += sql.slice(i, next); i = next; continue;
      }
    }
    if (sql[i] === "'") { const end = skipQuoted(i, "'"); out += sql.slice(i, end); i = end; continue; }
    if (sql[i] === '"') {
      const end = skipQuoted(i, '"');
      const identifier = sql.slice(i + 1, end - 1).replaceAll('""', '"');
      let dot = end;
      while (/\s/.test(sql[dot] ?? "")) dot++;
      if (identifier === "auth" && sql[dot] === ".") {
        let next = dot + 1;
        while (/\s/.test(sql[next] ?? "")) next++;
        if (sql[next] !== '"') throw new Error("Test migration rejected: unreviewed auth schema qualification.");
        const userEnd = skipQuoted(next, '"');
        const userIdentifier = sql.slice(next + 1, userEnd - 1).replaceAll('""', '"');
        if (userIdentifier !== "users") throw new Error("Test migration rejected: unreviewed auth object.");
        out += `"${authSchema}"."users"`; i = userEnd; authCount++; continue;
      }
      if (identifier === "public" && sql[dot] === ".") {
        out += `"${appSchema}"`; i = end; publicCount++; continue;
      }
      out += sql.slice(i, end); i = end; continue;
    }
    out += sql[i++];
  }
  if (authCount > 1) throw new Error("Test migration rejected: unexpected auth relocation count.");
  if (publicCount === 0 && /"public"\s*\./.test(sql)) throw new Error("Test migration rejected: public relocation was not applied.");
  return out;
}

export type BookingHarness = {
  appSchema: string;
  authSchema: string;
  target: TestDatabaseTarget;
  identity: Awaited<ReturnType<typeof inspectTestDatabaseIdentity>>;
  verification: Readonly<{ migrationIndices: readonly number[]; excludedMigrations: readonly string[]; constraints: number; rlsTables: number; policies: number; triggers: readonly string[] }>;
  sql: ReturnType<typeof postgres>;
  connection(): Promise<ReturnType<typeof postgres>>;
  disconnect(): Promise<void>;
  close(): Promise<void>;
};

/** Creates only a per-run application/auth schema after T009 identity verification. */
export async function createBookingHarness(source: Record<string, string | undefined> = process.env, beforeProfileMigration?: (sql: ReturnType<typeof postgres>) => Promise<void>): Promise<BookingHarness> {
  if (beforeProfileMigration && process.env.NODE_ENV !== "test") throw new Error("Migration fixture seam is test-only.");
  try { await verifyReviewedManifest(); }
  catch (error) { throw new Error(formatHarnessFailure("manifest verification", error, source)); }
  let target: TestDatabaseTarget;
  try { target = await pinTestDatabaseTarget(validateTestDatabaseTarget(source)); }
  catch (error) { throw new Error(formatHarnessFailure("target guard", error, source)); }
  const suffix = randomUUID().replaceAll("-", "").slice(0, 16);
  const appSchema = source.SAKINAH_TEST_APP_SCHEMA?.trim() || `sakinah_app_${suffix}`;
  const authSchema = source.SAKINAH_TEST_AUTH_SCHEMA?.trim() || `sakinah_auth_${appSchema.slice(-16)}`;
  verifyRunSchemaPair(appSchema, authSchema);
  const sql = postgres(target.url, { max: 1, idle_timeout: false, max_lifetime: false, prepare: false, connect_timeout: 5, onnotice: () => {}, connection: { search_path: `"${appSchema}","${authSchema}",public` } });
  let created = false;
  let phase = "identity check";
  let currentMigration = "";
  let currentStatementIndex: number | undefined;
  let extensionStatement = false;
  const writers: ReturnType<typeof postgres>[] = [];
  try {
    const identity = await inspectTestDatabaseIdentity(sql as never);
    phase = "extension check";
    if (!/^[a-z_][a-z0-9_]*$/.test(identity.extensionSchema)) throw new Error("Test target rejected: extension schema identifier invalid.");
    phase = "schema creation";
    await sql.unsafe(`SET search_path TO "${appSchema}", "${authSchema}", "${identity.extensionSchema}", public`);
    await sql.unsafe(`CREATE SCHEMA "${appSchema}"`);
    created = true;
    await sql.unsafe(`CREATE SCHEMA "${authSchema}"`);
    await sql.unsafe(`SET search_path TO "${appSchema}", "${authSchema}", "${identity.extensionSchema}", public`);
    phase = "auth stand-in";
    await sql.unsafe(`CREATE TABLE "${authSchema}"."users" (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text, email_confirmed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now())`);
    for (const migration of REVIEWED_MIGRATIONS) {
      if (migration.idx === 14) await beforeProfileMigration?.(sql);
      phase = "manifest application";
      currentMigration = migration.file;
      currentStatementIndex = undefined;
      const sourceText = await readFile(resolve(migrationDir, migration.file), "utf8");
      const relocated = relocateMigrationSql(sourceText, appSchema, authSchema);
      let statementIndex = 0;
      for (const statement of relocated.split("--> statement-breakpoint")) if (statement.trim()) {
        statementIndex++;
        currentStatementIndex = statementIndex;
        extensionStatement = migration.file === "0009_availability_constraints_rls.sql" && /CREATE\s+EXTENSION\s+IF\s+NOT\s+EXISTS\s+btree_gist/i.test(statement);
        await sql.unsafe(statement);
      }
    }
    phase = "constraint and RLS verification";
    const constraints = await sql<{ constraint_name: string }[]>`select conname as constraint_name from pg_constraint where connamespace = ${appSchema}::regnamespace`;
    const names = new Set(constraints.map((row) => row.constraint_name));
    for (const name of ["profiles_mobile_pattern_check", "profiles_preferred_language_check", "application_versions_full_name_check", "application_versions_years_check", "application_versions_specialties_check", "application_versions_licence_check", "application_documents_content_type_check", "application_documents_size_check", "review_decisions_reason_check", "review_decisions_identity_check", "notification_records_language_check", "pending_uploads_content_type_check", "pending_uploads_size_check", "availability_slots_duration_check", "availability_slots_no_overlap", "weekly_days_off_weekdays_range_check", "weekly_days_off_weekdays_sorted_check", "availability_closures_shape_check", "professional_accounts_booking_terms_revision_check", "bookings_active_slot_required_check", "bookings_consent_evidence_check", "bookings_price_minor_check", "booking_attempts_offers_object_check", "booking_continuations_state_check"]) {
      if (!names.has(name)) throw new Error("Test harness rejected: required reviewed constraint missing.");
    }
    const rls = await sql<{ relname: string; relrowsecurity: boolean }[]>`select relname, relrowsecurity from pg_class where relnamespace = ${appSchema}::regnamespace and relkind = 'r'`;
    if (rls.length !== REVIEWED_APP_TABLES.length || rls.some((table) => !table.relrowsecurity || !(REVIEWED_APP_TABLES as readonly string[]).includes(table.relname))) throw new Error("Test harness rejected: reviewed RLS table set is incomplete or disabled.");
    const policies = await sql<{ count: number }[]>`select count(*)::int as count from pg_policies where schemaname = ${appSchema}`;
    if (policies[0]?.count !== 0) throw new Error("Test harness rejected: unexpected RLS policy exists.");
    const triggers = await sql<{ tgname: string }[]>`select t.tgname from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace=${appSchema}::regnamespace and not t.tgisinternal`;
    const triggerNames = new Set(triggers.map((row) => row.tgname));
    if (!triggerNames.has("review_decisions_no_update") || !triggerNames.has("application_documents_after_delete") || !triggerNames.has("professional_booking_terms_revision_guard") || !triggerNames.has("booking_attempt_immutable_offer_guard") || !triggerNames.has("booking_accepted_evidence_guard")) throw new Error("Test harness rejected: reviewed triggers are missing.");
    return {
      appSchema,
      authSchema,
      target,
      identity,
      verification: Object.freeze({ migrationIndices: REVIEWED_MIGRATIONS.map(({ idx }) => idx), excludedMigrations: EXCLUDED_MIGRATIONS, constraints: names.size, rlsTables: rls.length, policies: policies[0]?.count ?? -1, triggers: [...triggerNames] }),
      sql,
      async connection() {
        const writer = postgres(target.url, { max: 1, idle_timeout: false, max_lifetime: false, prepare: false, connect_timeout: 5,
          onnotice: () => {}, onclose: () => { void writer.end({ timeout: 0 }); },
          connection: { search_path: `"${appSchema}","${authSchema}","${identity.extensionSchema}",public`, lock_timeout: 5000, statement_timeout: 10000 } });
        try { await inspectTestDatabaseIdentity(writer as never); }
        catch (error) { await writer.end({ timeout: 0 }); throw new Error(formatHarnessFailure("writer identity check", error, source)); }
        writers.push(writer);
        return writer;
      },
      disconnect: () => sql.end({ timeout: 5 }),
      async close() {
        if (identity.database !== "sakinah_test" || !appSchema.startsWith("sakinah_app_") || !authSchema.startsWith("sakinah_auth_")) throw new Error("Test cleanup rejected: run ownership could not be verified.");
        try {
          await Promise.all(writers.map((writer) => writer.end({ timeout: 5 })));
          await sql.unsafe(`DROP SCHEMA IF EXISTS "${appSchema}" CASCADE`);
          await sql.unsafe(`DROP SCHEMA IF EXISTS "${authSchema}" CASCADE`);
          await sql.end({ timeout: 5 });
        } catch (error) {
          throw new Error(formatHarnessFailure("cleanup", error, source));
        }
      },
    };
  } catch (error) {
    if (error instanceof Error && /btree_gist is not installed|extension schema identifier/i.test(error.message)) phase = "extension check";
    const primary = formatHarnessFailure(phase, error, source, phase === "manifest application" ? currentMigration : undefined, phase === "manifest application" ? currentStatementIndex : undefined);
    let cleanupError: unknown;
    if (created) {
      try { await sql.unsafe(`DROP SCHEMA IF EXISTS "${appSchema}" CASCADE`); await sql.unsafe(`DROP SCHEMA IF EXISTS "${authSchema}" CASCADE`); }
      catch (failure) { cleanupError = failure; }
    }
    await sql.end({ timeout: 5 }).catch((failure) => { cleanupError ??= failure; });
    if (cleanupError) throw new Error(`${formatHarnessFailure("cleanup", cleanupError, source)}; primary=${primary}`);
    const b2 = extensionStatement ? "; rule=B2 requires an already-installed no-op" : "";
    throw new Error(`${primary}${b2}`);
  }
}

/** A bounded signal, not a sleep: a failed schedule cannot hang the suite. */
export function bounded<T>(operation: PromiseLike<T>, label: string, milliseconds = 8000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Race deadline: ${label}`)), milliseconds);
    Promise.resolve(operation).then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/** Pause only after the real repository reaches the chosen lock/read/write boundary. */
export function writeBarrier(stage: Parameters<WriteProbe>[0] = "beforeWrite", rollback = false) {
  let signal!: () => void, release!: () => void;
  const arrived = new Promise<void>((resolve) => { signal = resolve; });
  const released = new Promise<void>((resolve) => { release = resolve; });
  const probe: WriteProbe = async (current) => {
    if (current !== stage) return;
    signal();
    await bounded(released, "barrier release");
    if (rollback) throw new Error("Synthetic first-writer rollback");
  };
  return { probe, arrived: () => bounded(arrived, "barrier arrival"), release };
}

/** Observe the actual blocker PID. Fresh coordinator queries yield naturally; elapsed time is never evidence. */
export async function observeBlocked(coordinator: ReturnType<typeof postgres>, waiter: number, blocker: number) {
  const deadline = Date.now() + 4000;
  for (;;) {
      const [row] = await coordinator`select ${blocker}::int = any(pg_blocking_pids(${waiter}::int)) as blocked,
        wait_event_type, query from pg_stat_activity where pid = ${waiter}::int`;
      if (row?.blocked && row.wait_event_type === "Lock") return;
      if (Date.now() >= deadline) throw new Error("Race deadline: PostgreSQL lock wait not observed");
      await new Promise<void>((resolve) => setImmediate(resolve));
  }
}

/** Drops only the exact per-run schema pair recorded by this harness, after fresh identity inspection. */
export async function cleanupRunSchemas(source: Record<string, string | undefined>, appSchema: string, authSchema: string): Promise<void> {
  if (!/^sakinah_app_([a-f0-9]{16})$/.test(appSchema) || authSchema !== `sakinah_auth_${appSchema.slice(-16)}`) throw new Error("Test cleanup rejected: schema pair is not run-owned.");
  const target = await pinTestDatabaseTarget(validateTestDatabaseTarget(source));
  let connectionLost = false;
  const sql = postgres(target.url, { max: 1, idle_timeout: false, max_lifetime: false, prepare: false, connect_timeout: 5, onnotice: () => {}, onclose: () => { connectionLost = true; void sql.end({ timeout: 0 }); } });
  try {
    const identity = await inspectTestDatabaseIdentity(sql as never);
    if (identity.database !== "sakinah_test") throw new Error("Test cleanup rejected: database identity mismatch.");
    const present = await sql<{ nspname: string }[]>`select nspname from pg_namespace where nspname in (${appSchema}, ${authSchema}) order by nspname`;
    if (connectionLost || present.length !== 2 || present[0]?.nspname !== [appSchema, authSchema].sort()[0] || present[1]?.nspname !== [appSchema, authSchema].sort()[1]) {
      throw new Error("Test cleanup rejected: exact run schema pair is incomplete or connection changed.");
    }
    await sql.unsafe(`DROP SCHEMA IF EXISTS "${appSchema}" CASCADE`);
    if (connectionLost) throw new Error("Test cleanup failed: database connection changed during schema removal.");
    await sql.unsafe(`DROP SCHEMA IF EXISTS "${authSchema}" CASCADE`);
    const remaining = await sql<{ nspname: string }[]>`select nspname from pg_namespace where nspname in (${appSchema}, ${authSchema})`;
    if (connectionLost || remaining.length !== 0) throw new Error("Test cleanup failed: exact run schema pair remains.");
  } catch (error) {
    throw new Error(formatHarnessFailure("cleanup", error, source));
  } finally {
    await sql.end({ timeout: 5 });
  }
}
