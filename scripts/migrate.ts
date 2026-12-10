// Applies every migration in drizzle/ in order, against DATABASE_DIRECT_URL (session or direct address).
// Run with `npm run db:migrate`. Prints the names of the migrations it applied and never the connection string.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const FOLDER = resolve(process.cwd(), "drizzle");

// Read .env.local if it exists. Node's own loader sets variables without printing them.
try {
  process.loadEnvFile(resolve(process.cwd(), ".env.local"));
} catch {
  // No .env.local: the check below says what is missing.
}

type JournalEntry = { tag: string; when: number };

function readJournal(): JournalEntry[] {
  const raw = readFileSync(resolve(FOLDER, "meta", "_journal.json"), "utf8");
  return (JSON.parse(raw) as { entries: JournalEntry[] }).entries;
}

/** Removes the connection string from any text before it is printed. */
function scrub(text: string, url: string): string {
  return url ? text.split(url).join("[REDACTED]") : text;
}

async function main(): Promise<void> {
  const url = process.env.DATABASE_DIRECT_URL ?? "";
  if (!url || /YOUR_|GENERATE_/.test(url)) {
    console.error("DATABASE_DIRECT_URL is missing or still a placeholder. Fill it in .env.local first.");
    process.exitCode = 1;
    return;
  }

  const journal = readJournal();
  // Migrations are applied one connection at a time, with prepared statements off (pooler friendly).
  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
  try {
    const db = drizzle(sql);

    // Drizzle applies the journal entries newer than the last one recorded in its own table.
    let lastApplied = 0;
    try {
      const rows = await sql<{ created_at: string }[]>`select max(created_at)::text as created_at from drizzle.__drizzle_migrations`;
      lastApplied = Number(rows[0]?.created_at ?? 0);
    } catch {
      // The table does not exist yet: nothing has been applied.
    }

    await migrate(db, { migrationsFolder: FOLDER });

    const applied = journal.filter((entry) => entry.when > lastApplied).map((entry) => entry.tag);
    if (applied.length === 0) {
      console.log("Nothing to apply. The database is up to date.");
    } else {
      console.log(`Applied ${applied.length} migration(s):`);
      for (const name of applied) console.log(`  ${name}`);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    console.error(`Migration failed: ${scrub(message, url)}`);
    process.exitCode = 1;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

await main();
