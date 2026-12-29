import { describe, expect, it, vi } from "vitest";
import { confirmTestIdentityBridge, createTestIdentityBridge, deleteTestIdentityBridge } from "@/lib/auth/test-identity-bridge";

const identity = { id: "11111111-1111-4111-8111-111111111111", email: "synthetic@example.test", createdAt: new Date("2026-12-29T10:00:00Z"), emailConfirmedAt: null };

describe("test Auth identity bridge", () => {
  it("creates the local stand-in with the exact successful provider identity", async () => {
    const calls: string[] = [];
    const result = await createTestIdentityBridge(
      async () => { calls.push("provider create"); return { ok: true, identity }; },
      async (row) => { calls.push("local insert"); expect(row).toBe(identity); },
      async () => { calls.push("provider compensate"); },
    );
    expect(result).toEqual({ ok: true, identity });
    expect(calls).toEqual(["provider create", "local insert"]);
  });

  it("compensates only the created provider ID when local insertion fails", async () => {
    const compensate = vi.fn(async (id: string) => { expect(id).toBe(identity.id); });
    const result = await createTestIdentityBridge(
      async () => ({ ok: true, identity }),
      async () => { throw new Error("local insert failed"); },
      compensate,
    );
    expect(result).toEqual({ ok: false });
    expect(compensate).toHaveBeenCalledTimes(1);
  });

  it("keeps provider compensation diagnostics out of the bridge result", async () => {
    const result = await createTestIdentityBridge(
      async () => ({ ok: true, identity }),
      async () => { throw new Error("SQL fixture row private-row-value"); },
      async () => { throw new Error("provider payload secret-value"); },
    );
    expect(result).toEqual({ ok: false });
    expect(JSON.stringify(result)).not.toContain("private-row-value");
    expect(JSON.stringify(result)).not.toContain("secret-value");
  });

  it("mirrors confirmation only after provider success and uses its timestamp", async () => {
    const confirmedAt = new Date("2026-12-29T10:30:00Z");
    const mirror = vi.fn(async (date: Date) => { expect(date).toBe(confirmedAt); });
    expect(await confirmTestIdentityBridge(async () => confirmedAt, mirror)).toBe(true);
    expect(await confirmTestIdentityBridge(async () => null, mirror)).toBe(false);
    expect(mirror).toHaveBeenCalledTimes(1);
  });

  it("removes the local row only after provider deletion succeeds", async () => {
    const removeLocal = vi.fn(async () => {});
    expect(await deleteTestIdentityBridge(async () => false, removeLocal)).toBe(false);
    expect(removeLocal).not.toHaveBeenCalled();
    expect(await deleteTestIdentityBridge(async () => true, removeLocal)).toBe(true);
    expect(removeLocal).toHaveBeenCalledTimes(1);
  });
});
