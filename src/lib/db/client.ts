import "server-only";
import { createAppDb } from "./postgres-js";
import postgres, { type TransactionSql } from "postgres";
import { getEnv } from "@/lib/env";
import type { AppDb } from "./types";
import { inspectTestDatabaseIdentity, validateTestDatabaseTarget } from "./test-target";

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
    const key = `test:${target.url}:${app}:${auth}`;
    if (holder.__sakinahDb?.key !== key) {
      let connectionLost = false;
      const sql = postgres(target.url, {
        prepare: false,
        max: 1,
        idle_timeout: false,
        max_lifetime: false,
        connect_timeout: 5,
        connection: { search_path: `"${app}","${auth}",public` },
        onnotice: () => {},
        // A closed physical connection invalidates this client. postgres.js otherwise reconnects transparently,
        // which would let the replacement connection run before its identity had been checked.
        onclose: () => {
          connectionLost = true;
          void sql.end({ timeout: 0 });
        },
      });
      const guardPendingQuery = <T extends object>(pending: T, run: (values: boolean) => Promise<unknown>): T => new Proxy(pending, {
        get(query, property, receiver) {
          if (property === "then") return (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => run(false).then(resolve, reject);
          if (property === "values") return (...args: unknown[]) => {
            const valuesMethod = Reflect.get(query, property, receiver) as (...args: unknown[]) => object;
            const valuesQuery = Reflect.apply(valuesMethod, query, args) as object;
            return guardPendingQuery(valuesQuery, () => run(true));
          };
          if (property === "execute") return () => {
            void run(false);
            return receiver;
          };
          return Reflect.get(query, property, receiver);
        },
      });
      const guardedClient = new Proxy(sql, {
        apply(client, _thisArg, args) {
          const pending = Reflect.apply(client, client, args);
          if (!pending || (typeof pending !== "object" && typeof pending !== "function") || typeof pending.then !== "function") return pending;
          return guardPendingQuery(pending, async (values) => {
            if (connectionLost) throw new Error("Test database rejected: app connection was replaced.");
            const connection = await client.reserve();
            try {
              if (connectionLost) throw new Error("Test database rejected: app connection was replaced.");
              await inspectTestDatabaseIdentity(connection);
              const query = Reflect.apply(connection, connection, args);
              return values ? await query.values() : await query;
            } finally {
              connection.release();
            }
          });
        },
        get(client, property, receiver) {
          if (property === "unsafe") {
            const unsafe = client.unsafe;
            return new Proxy(unsafe, {
              apply(method, _thisArg, args) {
                const pending = Reflect.apply(method, client, args);
                return guardPendingQuery(pending, async (values) => {
                  if (connectionLost) throw new Error("Test database rejected: app connection was replaced.");
                  const connection = await client.reserve();
                  try {
                    if (connectionLost) throw new Error("Test database rejected: app connection was replaced.");
                    await inspectTestDatabaseIdentity(connection);
                    const pending = Reflect.apply(connection.unsafe, connection, args) as ReturnType<typeof connection.unsafe>;
                    return values ? await pending.values() : await pending;
                  } finally {
                    connection.release();
                  }
                });
              },
            });
          }
          if (property === "begin") {
            const begin = client.begin;
            return new Proxy(begin, {
              apply(method, _thisArg, args) {
                const callback = args[args.length - 1];
                if (typeof callback !== "function") throw new Error("Test database rejected: invalid transaction callback.");
                const guardedArgs = [...args];
                guardedArgs[guardedArgs.length - 1] = async (connection: TransactionSql) => {
                  if (connectionLost) throw new Error("Test database rejected: app connection was replaced.");
                  await inspectTestDatabaseIdentity(connection);
                  if (connectionLost) throw new Error("Test database rejected: app connection was replaced.");
                  return Reflect.apply(callback, undefined, [connection]);
                };
                return Reflect.apply(method, client, guardedArgs);
              },
            });
          }
          return Reflect.get(client, property, receiver);
        },
      });
      holder.__sakinahDb = { key, db: createAppDb(guardedClient) };
    }
    return holder.__sakinahDb.db;
  }
  if (!holder.__sakinahDb || holder.__sakinahDb.key !== "production") {
    const sql = postgres(env.DATABASE_URL, { prepare: false, max: 10, idle_timeout: 20, connect_timeout: 10 });
    holder.__sakinahDb = { key: "production", db: createAppDb(sql) };
  }
  return holder.__sakinahDb.db;
}
