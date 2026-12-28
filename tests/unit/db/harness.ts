import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { drizzle } from "drizzle-orm/pglite";
import { readFile } from "node:fs/promises";
import { REVIEWED_MIGRATIONS } from "../booking/harness";
import * as schema from "@/lib/db/schema";
import type { AppDb } from "@/lib/db/types";

/**
 * Postgres inside the test process (no Docker, no network). It has a stub `auth.users` table, the generated migration
 * and 0001_constraints_rls.sql. It does NOT run any migration that calls cron.schedule (0002 and 0003), which need the pg_cron extension.
 * It loads the btree_gist extension, which migration 0009 (slice 004) creates; PGlite only knows an extension that is passed in here.
 */
/** The migration files that run in the test database, in order. */
export function testMigrationNames(): string[] {
  return REVIEWED_MIGRATIONS.map(({ file }) => file.slice(0, -4));
}

export type TestDb = {
  /** Drizzle client, the same type the repositories take. */
  db: AppDb;
  /** The raw database, for SQL the tests write by hand. */
  pg: PGlite;
  /** Adds a row to the stub auth.users and returns its id. */
  createAuthUser: (email?: string) => Promise<string>;
  close: () => Promise<void>;
};

export async function createTestDb(): Promise<TestDb> {
  const pg = new PGlite({ extensions: { btree_gist } });
  // The stand-in for Supabase's own table. Only the columns this slice reads or writes.
  await pg.exec(`
    CREATE SCHEMA auth;
    CREATE TABLE auth.users (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      email text,
      email_confirmed_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    );
  `);

  for (const name of testMigrationNames()) {
    const sql = await readFile(new URL(`../../../drizzle/${name}.sql`, import.meta.url), "utf8");
    for (const statement of sql.split("--> statement-breakpoint")) {
      if (statement.trim()) await pg.exec(statement);
    }
  }

  const db = drizzle(pg, { schema }) as unknown as AppDb;
  let counter = 0;
  return {
    db,
    pg,
    async createAuthUser(email = `user${++counter}@example.test`) {
      const result = await pg.query<{ id: string }>("INSERT INTO auth.users (email) VALUES ($1) RETURNING id", [email]);
      return result.rows[0].id;
    },
    close: () => pg.close(),
  };
}
