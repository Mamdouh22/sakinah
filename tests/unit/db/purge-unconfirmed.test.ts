import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { UNCONFIRMED_PURGE_CONDITION, UNCONFIRMED_PURGE_STATEMENT } from "@/lib/db/purge-unconfirmed";
import { createTestDb, type TestDb } from "./harness";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

async function userAged(email: string, days: number, confirmed: boolean) {
  await t.pg.query(
    `INSERT INTO auth.users (email, email_confirmed_at, created_at)
     VALUES ($1, ${confirmed ? `now() - make_interval(days => $2)` : "NULL"}, now() - make_interval(days => $2))`,
    [email, days],
  );
}

describe("unconfirmed-account purge (FR-007a)", () => {
  it("selects only unconfirmed accounts older than 7 days", async () => {
    await userAged("six-unconfirmed@example.test", 6, false);
    await userAged("eight-unconfirmed@example.test", 8, false);
    await userAged("eight-confirmed@example.test", 8, true);
    await userAged("old-confirmed@example.test", 400, true);
    const selected = await t.pg.query<{ email: string }>(`SELECT email FROM auth.users WHERE ${UNCONFIRMED_PURGE_CONDITION} ORDER BY email`);
    expect(selected.rows.map((r) => r.email)).toEqual(["eight-unconfirmed@example.test"]);
  });

  it("the delete statement removes only that account and the rest stay", async () => {
    await t.pg.query(UNCONFIRMED_PURGE_STATEMENT);
    const left = await t.pg.query<{ email: string }>("SELECT email FROM auth.users ORDER BY email");
    expect(left.rows.map((r) => r.email)).toEqual(["eight-confirmed@example.test", "old-confirmed@example.test", "six-unconfirmed@example.test"]);
  });

  it("the migration file uses the same condition and schedules a daily job named purge-unconfirmed", () => {
    const sql = readFileSync(resolve(process.cwd(), "drizzle", "0003_purge_unconfirmed.sql"), "utf8");
    expect(sql).toContain(UNCONFIRMED_PURGE_CONDITION);
    expect(sql).toContain("'purge-unconfirmed'");
    expect(sql).toMatch(/'\d+ \d+ \* \* \*'/);
  });
});
