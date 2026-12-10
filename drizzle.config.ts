import { defineConfig } from "drizzle-kit";

// Used by `drizzle-kit generate` (needs no database and no environment variable)
// and by any drizzle-kit command that connects. The connection address is read
// from the environment only when it is set, so loading this file never fails and
// never prints it. scripts/migrate.ts is the other place that reads it.
const url = process.env.DATABASE_DIRECT_URL;

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  schemaFilter: ["public"],
  ...(url ? { dbCredentials: { url } } : {}),
});
