import { describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import type { AppDb } from "@/lib/db/types";
import { withProfessionalWriteLock } from "@/lib/availability/write-lock";

const PRO = "11111111-1111-4111-8111-111111111111";

function fakeDb(rows: Array<{ id: string }> = [{ id: PRO }]) {
  const execute = vi.fn(async () => rows);
  const tx = { execute };
  const transaction = vi.fn(async (work: (tx: typeof tx) => Promise<unknown>, options: unknown) => {
    expect(options).toEqual({ isolationLevel: "read committed" });
    return work(tx);
  });
  return { db: { transaction } as unknown as AppDb, execute, transaction };
}

describe("professional write gate", () => {
  it("locks only the requested parent in a separate READ COMMITTED statement before protected work", async () => {
    const { db, execute, transaction } = fakeDb();
    const order: string[] = [];
    execute.mockImplementation(async (statement) => {
      order.push("lock");
      const query = new PgDialect().sqlToQuery(statement as never);
      expect(query.sql).toMatch(/^SELECT id FROM profiles WHERE id = \$1 FOR NO KEY UPDATE$/i);
      expect(query.params).toEqual([PRO]);
      return [{ id: PRO }];
    });
    const result = await withProfessionalWriteLock(db, PRO, async () => {
      order.push("protected read/write");
      return "done";
    });
    expect(result).toBe("done");
    expect(order).toEqual(["lock", "protected read/write"]);
    expect(transaction).toHaveBeenCalledTimes(1);
  });

  it("refuses a missing parent before protected work", async () => {
    const { db } = fakeDb([]);
    const protectedWork = vi.fn(async () => "unreachable");
    await expect(withProfessionalWriteLock(db, PRO, protectedWork)).rejects.toThrow("parent profile is missing");
    expect(protectedWork).not.toHaveBeenCalled();
  });
});
