import { describe, expect, it } from "vitest";
import { shortenFileName } from "@/lib/file-name";

describe("shortenFileName", () => {
  it("leaves a short name alone", () => {
    expect(shortenFileName("receipt.png")).toBe("receipt.png");
  });
  it("shortens in the middle and keeps the extension", () => {
    const out = shortenFileName("scan-of-the-receipt-from-the-bank-app-2026-12-09.png");
    expect(out.endsWith(".png")).toBe(true);
    expect(out).toContain("…");
    expect(out.length).toBeLessThanOrEqual(28);
    expect(out.startsWith("scan-of-the")).toBe(true);
    expect(out).toContain("2-09.png");
  });
  it("keeps a double extension's last part and never exceeds the limit", () => {
    const out = shortenFileName("a-very-long-archive-name-for-the-statement.final.pdf", 24);
    expect(out.endsWith(".pdf")).toBe(true);
    expect(out.length).toBeLessThanOrEqual(24);
  });
  it("handles names with no extension and Arabic names", () => {
    expect(shortenFileName("x".repeat(60)).length).toBeLessThanOrEqual(28);
    const arabic = shortenFileName("إيصال-التحويل-البنكي-الخاص-بجلسة-شهر-ديسمبر-2026.jpg");
    expect(arabic.endsWith(".jpg")).toBe(true);
    expect(arabic.length).toBeLessThanOrEqual(28);
  });
  it("does not treat a leading dot as an extension", () => {
    expect(shortenFileName(".".padEnd(50, "a")).length).toBeLessThanOrEqual(28);
  });
});
