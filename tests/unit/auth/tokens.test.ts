import { describe, expect, it } from "vitest";
import { TOKEN_LIFETIME_MS, expiryFor, generateToken, hashToken, isExpired, newToken } from "@/lib/auth/tokens";

const T0 = new Date("2026-12-10T10:00:00Z");

describe("token primitives", () => {
  it("makes 32 random bytes as base64url", () => {
    const token = generateToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/); // 32 bytes = 43 characters, no padding
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
    expect(generateToken()).not.toBe(token);
  });

  it("hashes with SHA-256 to a stable 64-character hex value", () => {
    expect(hashToken("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(hashToken("abc")).toBe(hashToken("abc"));
    expect(hashToken("abc")).not.toBe(hashToken("abd"));
  });

  it("never stores the raw token", () => {
    const { token, tokenHash, expiresAt } = newToken("confirm_email", T0);
    const stored = JSON.stringify({ tokenHash, expiresAt });
    expect(stored).not.toContain(token);
    expect(tokenHash).toBe(hashToken(token));
    expect(tokenHash).not.toBe(token);
  });

  it("lasts 24 hours for a confirmation and 1 hour for a reset", () => {
    expect(TOKEN_LIFETIME_MS).toEqual({ confirm_email: 86_400_000, reset_password: 3_600_000 });
    expect(expiryFor("confirm_email", T0).toISOString()).toBe("2026-12-11T10:00:00.000Z");
    expect(expiryFor("reset_password", T0).toISOString()).toBe("2026-12-10T11:00:00.000Z");
  });

  it("is valid one millisecond before the expiry and expired at the expiry", () => {
    const expiresAt = expiryFor("reset_password", T0);
    expect(isExpired(expiresAt, new Date(expiresAt.getTime() - 1))).toBe(false);
    expect(isExpired(expiresAt, expiresAt)).toBe(true);
    expect(isExpired(expiresAt, new Date(expiresAt.getTime() + 1))).toBe(true);
  });
});
