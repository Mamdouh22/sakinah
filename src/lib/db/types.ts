import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as schema from "./schema";

/**
 * The database type that repositories accept. Both the real driver (postgres-js) and the in-process test
 * database (PGlite) satisfy it, so the same repository code runs against both.
 */
export type AppDb = PgDatabase<PgQueryResultHKT, typeof schema>;
