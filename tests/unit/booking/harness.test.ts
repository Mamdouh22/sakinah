import { describe, expect, it, vi } from "vitest";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { inspectTestDatabaseIdentity } from "@/lib/db/test-target";
import { createBookingHarness, EXCLUDED_MIGRATIONS, formatHarnessFailure, REVIEWED_MIGRATIONS, REVIEWED_APP_TABLES, relocateMigrationSql, sanitizePostgresDiagnostic, verifyReviewedManifest, verifyRunSchemaPair, withVerifiedTestIdentity } from "./harness";
import { reservationFixture, syntheticEditorActor } from "./fixtures";

describe("T010 offline harness and reviewed migration manifest", () => {
  it("006 T005 registers exactly the tables created by the reviewed manifest", async () => {
    const tables: string[] = [];
    for (const migration of REVIEWED_MIGRATIONS) {
      const sql = await readFile(resolve(process.cwd(), "drizzle", migration.file), "utf8");
      tables.push(...[...sql.matchAll(/CREATE TABLE "([a-z_]+)"/g)].map((match) => match[1]));
    }
    expect([...REVIEWED_APP_TABLES].sort()).toEqual(tables.sort());
  });

  it("006 T005 rejects mismatched schema ownership before client construction", () => {
    expect(() => verifyRunSchemaPair("sakinah_app_0123456789abcdef", "sakinah_auth_0123456789abcdef")).not.toThrow();
    expect(() => verifyRunSchemaPair("sakinah_app_0123456789abcdef", "sakinah_auth_fedcba9876543210")).toThrow("schema pair is invalid");
    expect(() => verifyRunSchemaPair("public", "auth")).toThrow("schema pair is invalid");
  });
  it("preserves the approved Stage 1A migrations, appends Stages 1B/1C, and excludes all three service migrations", async () => {
    await verifyReviewedManifest();
    expect(REVIEWED_MIGRATIONS.map((migration) => migration.idx)).toEqual([0, 1, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15]);
    expect(EXCLUDED_MIGRATIONS).toEqual(["0002_cron_jobs.sql", "0003_purge_unconfirmed.sql", "0007_onboarding_cron.sql"]);
  });

  it("relocates only schema identifiers and preserves B1 and B2 statements", () => {
    const sql = 'CREATE TABLE "public"."a" (id uuid); ALTER TABLE "public"."a" ADD FOREIGN KEY (id) REFERENCES "auth"."users" (id); CREATE EXTENSION IF NOT EXISTS btree_gist;';
    const result = relocateMigrationSql(sql, "sakinah_app_0123456789abcdef", "sakinah_auth_0123456789abcdef");
    expect(result).toContain('"sakinah_app_0123456789abcdef"."a"');
    expect(result).toContain('"sakinah_auth_0123456789abcdef"."users"');
    expect(result).toContain("CREATE EXTENSION IF NOT EXISTS btree_gist");
    expect(() => relocateMigrationSql(sql, "bad", "also_bad")).toThrow("schema identifier invalid");
  });

  it("can relocate every reviewed migration without altering comments, literals, triggers or the extension statement", async () => {
    for (const migration of REVIEWED_MIGRATIONS) {
      const source = await readFile(resolve(process.cwd(), "drizzle", migration.file), "utf8");
      const result = relocateMigrationSql(source, "sakinah_app_0123456789abcdef", "sakinah_auth_0123456789abcdef");
      expect(result, migration.file).not.toContain('"public".');
      if (migration.file === "0000_accounts_tables.sql") expect(result).toContain('REFERENCES "sakinah_auth_0123456789abcdef"."users"');
      if (migration.file === "0006_onboarding_constraints_rls.sql") {
        expect(result).toContain('CREATE TRIGGER "application_documents_after_delete"');
        expect(result).toContain('INSERT INTO "storage_deletions"');
      }
      if (migration.file === "0009_availability_constraints_rls.sql") expect(result).toContain("CREATE EXTENSION IF NOT EXISTS btree_gist");
    }
    const literal = relocateMigrationSql("-- public.schema comment\nSELECT 'public.table text'; CREATE TABLE \"public\".\"x\" (id int);", "sakinah_app_0123456789abcdef", "sakinah_auth_0123456789abcdef");
    expect(literal).toContain("-- public.schema comment");
    expect(literal).toContain("'public.table text'");
  });

  it("stops on local identity mismatch before invoking any write", async () => {
    const write = vi.fn(async () => "wrote");
    const wrongTarget = vi.fn(async () => [{ database_name: "postgres", server_address: "127.0.0.1", server_port: 5433, current_role: "postgres", session_role: "postgres", version_num: 190000, btree_gist_schema: "public" }]);
    await expect(withVerifiedTestIdentity(wrongTarget as never, write)).rejects.toThrow("connected database is not sakinah_test");
    expect(write).not.toHaveBeenCalled();
  });

  it("projects the server address through host() without changing its alias", async () => {
    const source = await readFile(resolve(process.cwd(), "src/lib/db/test-target.ts"), "utf8");
    expect(source).toMatch(/host\(inet_server_addr\(\)\)\s+as\s+server_address/i);
    expect(source).not.toMatch(/inet_server_addr\(\)::text\s+as\s+server_address/i);
  });

  it.each([
    ["IPv4 loopback", "127.0.0.1"],
    ["IPv6 loopback", "::1"],
  ])("accepts valid %s identity", async (_label, address) => {
    const sql = vi.fn(async () => [{ database_name: "sakinah_test", server_address: address, server_port: 5433, current_role: "postgres", session_role: "postgres", version_num: 190000, btree_gist_schema: "public" }]);
    await expect(inspectTestDatabaseIdentity(sql as never)).resolves.toMatchObject({ database: "sakinah_test", address, port: 5433, role: "postgres" });
    expect(sql).toHaveBeenCalledOnce();
  });

  it.each([
    ["non-loopback address", { server_address: "192.0.2.1" }, "address or port mismatch"],
    ["null address", { server_address: null }, "address or port mismatch"],
    ["wrong port", { server_port: 5432 }, "address or port mismatch"],
    ["wrong database", { database_name: "postgres" }, "connected database is not sakinah_test"],
    ["wrong current role", { current_role: "app" }, "connected login role mismatch"],
    ["wrong session role", { session_role: "app" }, "connected login role mismatch"],
    ["missing btree_gist", { btree_gist_schema: null }, "btree_gist is not installed"],
    ["unsupported server version", { version_num: 140000 }, "column-specific SET NULL support"],
  ] as const)("rejects %s", async (_label, override, expected) => {
    const write = vi.fn(async () => "wrote");
    const sql = vi.fn(async () => [{
      database_name: "sakinah_test", server_address: "127.0.0.1", server_port: 5433,
      current_role: "postgres", session_role: "postgres", version_num: 190000, btree_gist_schema: "public",
      ...override,
    }]);
    await expect(withVerifiedTestIdentity(sql as never, write)).rejects.toThrow(expected);
    expect(write).not.toHaveBeenCalled();
  });

  it("stops before writes when btree_gist is missing", async () => {
    const write = vi.fn(async () => "wrote");
    const missingExtension = vi.fn(async () => [{ database_name: "sakinah_test", server_address: "127.0.0.1", server_port: 5433, current_role: "postgres", session_role: "postgres", version_num: 190000, btree_gist_schema: null }]);
    await expect(withVerifiedTestIdentity(missingExtension as never, write)).rejects.toThrow("btree_gist is not installed");
    expect(write).not.toHaveBeenCalled();
  });

  it("reports phase, manifest location and SQLSTATE while scrubbing URLs, host, port, user and passwords", () => {
    const url = "postgresql://postgres:fixture-password@localhost:5433/sakinah_test";
    const source = {
      SAKINAH_TEST_DATABASE_URL: url,
      SAKINAH_TEST_SUPABASE_SECRET_KEY: "fixture-provider-key",
      SAKINAH_TEST_RATE_LIMIT_HMAC_SECRET: "fixture-hmac-secret",
    };
    const fake = Object.assign(new Error(`connect failed for ${url}; password=fixture-password; host localhost port 5433`), {
      code: "42601",
      detail: `detail echoed ${url} fixture-provider-key fixture-hmac-secret SQL fixture row private-row-value`,
    });
    const diagnostic = sanitizePostgresDiagnostic(fake, source);
    const formatted = formatHarnessFailure("manifest application", fake, source, "0009_availability_constraints_rls.sql", 3);
    const output = `${JSON.stringify(diagnostic)} ${formatted}`;
    for (const forbidden of [url, "fixture-password", "fixture-provider-key", "fixture-hmac-secret", "private-row-value", "localhost", "5433", "postgres"]) {
      expect(output.toLowerCase()).not.toContain(forbidden.toLowerCase());
    }
    expect(diagnostic.sqlstate).toBe("42601");
    expect(diagnostic.message).toBe("database operation failed");
    expect(diagnostic.detail).toBe("omitted");
    expect(formatted).toContain("phase=manifest application; file=0009_availability_constraints_rls.sql; statement=3; SQLSTATE=42601");
    expect(formatted).toContain("message=");
    expect(formatted).toContain("detail=");
  });

  it("rejects non-reviewed schemas instead of weakening or stripping migration SQL", () => {
    expect(() => relocateMigrationSql('CREATE TABLE "public"."a" (id uuid);', "sakinah_app_0123456789abcdef", "sakinah_auth_0123456789abcdef; DROP SCHEMA public" )).toThrow("schema identifier invalid");
  });
});

describe("T010 local positive harness", () => {
  it.skipIf(process.env.SAKINAH_TEST_RUN_LOCAL_POSITIVE !== "1")("006 T005 isolates two local runs and registers protected approval and wrong-actor fixtures", async () => {
    try { process.loadEnvFile(resolve(process.cwd(), ".env.local")); } catch { /* guarded below */ }
    // Do not inherit a prior e2e run's schema pair into these independently allocated runs.
    const source = { ...process.env, SAKINAH_TEST_APP_SCHEMA: undefined, SAKINAH_TEST_AUTH_SCHEMA: undefined };
    const first = await createBookingHarness(source);
    try {
      const second = await createBookingHarness(source);
      try {
        expect(first.appSchema).not.toBe(second.appSchema);
        expect(first.authSchema).not.toBe(second.authSchema);
        const owner = await reservationFixture(first, { verified: true });
        const peer = await reservationFixture(first);
        expect(peer.professionalId).not.toBe(owner.professionalId);
        for (const role of ["client", "applicant", "rejected", "admin"] as const) {
          const actor = await syntheticEditorActor(first, role);
          expect(await first.sql`select account_id from professional_accounts where account_id=${actor.id}`).toHaveLength(0);
        }
        expect(await second.sql`select id from profiles`).toHaveLength(0);
        const evidence = await first.sql`select v.licence_number, d.licence_check from application_versions v
          join review_decisions d on d.application_id=v.application_id and d.version_no=v.version_no where d.id=${owner.decisionId}`;
        expect(evidence[0]).toMatchObject({ licence_number: "PSY-12345", licence_check: true });
        expect(await first.sql`select id from bookings`).toHaveLength(0);
      } finally { await second.close(); }
    } finally { await first.close(); }
  });
  it.skipIf(process.env.SAKINAH_TEST_RUN_LOCAL_POSITIVE !== "1")("local positive applies the reviewed manifest and cleans its unique schema pair", async () => {
    try { process.loadEnvFile(resolve(process.cwd(), ".env.local")); } catch { /* the guard reports the missing variable by name */ }
    const harness = await createBookingHarness(process.env);
    try {
      expect(harness.identity).toMatchObject({ database: "sakinah_test", port: 5433, role: "postgres", extensionSchema: expect.any(String) });
      expect(harness.identity.address === "127.0.0.1" || harness.identity.address === "::1").toBe(true);
      expect(harness.verification).toMatchObject({ migrationIndices: [0, 1, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15], excludedMigrations: ["0002_cron_jobs.sql", "0003_purge_unconfirmed.sql", "0007_onboarding_cron.sql"], constraints: expect.any(Number), rlsTables: 21, policies: 0 });
      expect(harness.verification.constraints).toBeGreaterThanOrEqual(40);
      expect(harness.verification.triggers).toContain("application_documents_after_delete");
      expect(harness.appSchema).toMatch(/^sakinah_app_[a-f0-9]{16}$/);
      expect(harness.authSchema).toBe(`sakinah_auth_${harness.appSchema.slice(-16)}`);
      const safeResult = {
        database: harness.identity.database,
        serverAddress: harness.identity.address,
        serverPort: harness.identity.port,
        serverVersionNum: harness.identity.versionNum,
        extensionSchema: harness.identity.extensionSchema,
        migrationIndices: harness.verification.migrationIndices,
        excludedMigrations: harness.verification.excludedMigrations,
        constraintCount: harness.verification.constraints,
        rlsTables: harness.verification.rlsTables,
        policies: harness.verification.policies,
        triggers: harness.verification.triggers,
      };
      await harness.close();
      console.log(`Local test target verified: ${JSON.stringify({ ...safeResult, runSchemasCleaned: true })}`);
    } finally {
      await harness.disconnect().catch(() => {});
    }
  });
});
