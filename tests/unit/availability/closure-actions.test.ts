import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionDeps } from "@/lib/availability/slot-actions";
import { addClosureCore, setWeeklyDaysOffCore } from "@/lib/availability/closure-actions";

const { replaceWeeklyDaysOff, insertClosure } = vi.hoisted(() => ({ replaceWeeklyDaysOff: vi.fn(), insertClosure: vi.fn() }));
vi.mock("@/lib/availability/repo", () => ({
  deleteClosure: vi.fn(),
  insertClosure,
  readUpcomingClosures: vi.fn(),
  readWeeklyDaysOff: vi.fn(),
  replaceWeeklyDaysOff,
}));

const clockValue = new Date("2026-12-20T10:00:00Z");
const now = vi.fn(() => clockValue);
const deps = { db: {} as ActionDeps["db"], now, account: { id: "11111111-1111-4111-8111-111111111111", role: "professional" } } satisfies ActionDeps;

describe("closure actions pass a deferred protection clock", () => {
  beforeEach(() => { now.mockClear(); replaceWeeklyDaysOff.mockReset(); insertClosure.mockReset(); });

  it("passes the weekly clock to the repository without sampling it before the lock", async () => {
    replaceWeeklyDaysOff.mockResolvedValue({ ok: true, weekdays: [1] });
    await expect(setWeeklyDaysOffCore(deps, { weekdays: [1] })).resolves.toEqual({ ok: true, weekdays: [1] });
    expect(now).not.toHaveBeenCalled();
    expect(replaceWeeklyDaysOff).toHaveBeenCalledWith(deps.db, expect.objectContaining({ professionalId: deps.account.id, now }));
  });

  it("passes the same deferred clock for post-lock closure date validation", async () => {
    insertClosure.mockResolvedValue({ ok: true, id: "22222222-2222-4222-8222-222222222222" });
    await expect(addClosureCore(deps, { cairoDate: "2027-01-12", wholeDay: true })).resolves.toMatchObject({ ok: true });
    expect(now).toHaveBeenCalledTimes(1); // action validates input; repository samples the callback after acquiring the parent gate
    expect(insertClosure).toHaveBeenCalledWith(deps.db, expect.objectContaining({ professionalId: deps.account.id, now }));
  });
});
