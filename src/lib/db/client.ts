import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getEnv } from "@/lib/env";
import * as schema from "./schema";
import type { AppDb } from "./types";
import { validateTestDatabaseTarget } from "./test-target";

/**
 * The app's database connection (data-model.md). It uses DATABASE_URL, the pooled address, with prepared statements
 * OFF because the pooler does not support them (research R-12). Created on first use, never at import time, and kept
 * across hot reloads in development. The connection string is never logged.
 */
const holder = globalThis as unknown as { __sakinahDb?: { key: string; db: AppDb } };

export function db(): AppDb {
  const env = getEnv();
  if (env.SAKINAH_TEST_MODE) {
    if (process.env.SAKINAH_TEST_PREFLIGHT_PASSED !== "1") throw new Error("Test database rejected: Playwright preflight receipt missing.");
    const target = validateTestDatabaseTarget(process.env);
    const app = env.SAKINAH_TEST_APP_SCHEMA, auth = env.SAKINAH_TEST_AUTH_SCHEMA;
    const key = `test:${app}:${auth}`;
    if (holder.__sakinahDb?.key !== key) {
      const sql = postgres(target.url, { prepare: false, max: 1, idle_timeout: false, max_lifetime: false, connect_timeout: 5, connection: { search_path: `"${app}","${auth}",public` }, onnotice: () => {} });
      holder.__sakinahDb = { key, db: drizzle(sql, { schema }) as unknown as AppDb };
    }
    return holder.__sakinahDb.db;
  }
  if (!holder.__sakinahDb || holder.__sakinahDb.key !== "production") {
    const sql = postgres(env.DATABASE_URL, { prepare: false, max: 10, idle_timeout: 20, connect_timeout: 10 });
    holder.__sakinahDb = { key: "production", db: drizzle(sql, { schema }) as unknown as AppDb };
  }
  return holder.__sakinahDb.db;
}
