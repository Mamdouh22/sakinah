import { drizzle } from "drizzle-orm/postgres-js";
import type { Sql } from "postgres";
import * as schema from "./schema";
import type { AppDb } from "./types";

const databases = new WeakMap<Sql, AppDb>();

/** One codec boundary for clients shared by raw SQL and Drizzle, including transactions on that client. */
export function createAppDb(client: Sql): AppDb {
  const existing = databases.get(client);
  if (existing) return existing;

  // Drizzle overwrites these same driver tables during construction. Capture before it can do so.
  // Every timestamp column in our schema is timestamptz/date mode; its mapper accepts a native Date.
  const parseInstant = client.options.parsers[1184];
  const serializeInstant = client.options.serializers[1184];
  const serializeJson = client.options.serializers[3802];
  const db = drizzle(client, { schema }) as unknown as AppDb;
  client.options.parsers[1184] = parseInstant;
  client.options.serializers[1184] = serializeInstant;

  // ORM JSONB parameters are already JSON text; raw sql.json(object/array) parameters are not.
  // Keep the adapter's text contract and encode the raw structured values once, including in tx.json().
  const serializeJsonParameter = (value: unknown) => typeof value === "string" ? value : serializeJson(value);
  client.options.serializers[114] = serializeJsonParameter;
  client.options.serializers[3802] = serializeJsonParameter;
  databases.set(client, db);
  return db;
}
