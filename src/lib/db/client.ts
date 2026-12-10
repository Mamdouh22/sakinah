import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getEnv } from "@/lib/env";
import * as schema from "./schema";
import type { AppDb } from "./types";

/**
 * The app's database connection (data-model.md). It uses DATABASE_URL, the pooled address, with prepared statements
 * OFF because the pooler does not support them (research R-12). Created on first use, never at import time, and kept
 * across hot reloads in development. The connection string is never logged.
 */
const holder = globalThis as unknown as { __sakinahDb?: AppDb };

export function db(): AppDb {
  if (!holder.__sakinahDb) {
    const sql = postgres(getEnv().DATABASE_URL, { prepare: false, max: 10, idle_timeout: 20, connect_timeout: 10 });
    holder.__sakinahDb = drizzle(sql, { schema }) as unknown as AppDb;
  }
  return holder.__sakinahDb;
}
