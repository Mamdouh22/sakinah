import postgres from "postgres";
import { cairoDay, cairoWallClockToUtc } from "../../../src/lib/time";
import { createTestAccount, loadTestEnv, seedAppSession, type TestAccount } from "./accounts";
import { sessionCookiesWithId, type BrowserCookie } from "./session";

/**
 * Helpers for the slice 004 specs whose tests each need their OWN professional (the weekly day off belongs to the account,
 * and tests run in parallel): a new signed-in professional, and direct database writes for states the screens never create.
 */

/** A new professional account, signed in, with its app session seeded. Cookies are for `browser.newContext().addCookies`. */
export async function freshPro(base: string): Promise<{ pro: TestAccount; cookies: BrowserCookie[] }> {
  const account = await createTestAccount("professional", { fullName: "Mona Ali" });
  let login = await sessionCookiesWithId(account.email, account.password, base).catch(() => null);
  for (let attempt = 1; !login && attempt < 4; attempt++) {
    await new Promise((done) => setTimeout(done, 2000 * attempt));
    login = await sessionCookiesWithId(account.email, account.password, base).catch(() => null);
  }
  if (!login?.sessionId) throw new Error("The test session has no session id.");
  await seedAppSession(login.sessionId, account.id);
  return { pro: account, cookies: login.cookies };
}

async function withSql<T>(run: (sql: postgres.Sql) => Promise<T>): Promise<T> {
  loadTestEnv();
  const sql = postgres(process.env.DATABASE_DIRECT_URL ?? "", { max: 1, prepare: false, onnotice: () => {} });
  try {
    return await run(sql);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** Writes slots straight to the database, in any state, on a Cairo day: `[hour, minute, minutes, state]`. */
export async function seedSlotsOn(proId: string, dayKey: string, rows: [number, number, number, string][]) {
  await withSql(async (sql) => {
    const day = cairoDay(`${dayKey}T12:00:00Z`);
    for (const [h, m, d, state] of rows) {
      await sql`insert into public.availability_slots (professional_id, starts_at, duration_minutes, state) values (${proId}, ${cairoWallClockToUtc(day, h, m).toISOString()}, ${d}, ${state}::public.slot_state)`;
    }
  });
}

/** Writes a closure straight to the database: a whole day, or `[from, to)` hours on that day. */
export async function seedClosureOn(proId: string, dayKey: string, over: { fromHour?: number; toHour?: number; reason?: string } = {}) {
  await withSql(async (sql) => {
    const day = cairoDay(`${dayKey}T12:00:00Z`);
    const whole = over.fromHour === undefined || over.toHour === undefined;
    const from = whole ? null : cairoWallClockToUtc(day, over.fromHour as number, 0).toISOString();
    const to = whole ? null : cairoWallClockToUtc(day, over.toHour as number, 0).toISOString();
    await sql`insert into public.availability_closures (professional_id, cairo_date, whole_day, starts_at, ends_at, reason) values (${proId}, ${dayKey}, ${whole}, ${from}, ${to}, ${over.reason ?? null})`;
  });
}
