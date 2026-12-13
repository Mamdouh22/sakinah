import { describe, expect, it } from "vitest";
import { MAX_DOCUMENT_BYTES, checkFile } from "@/lib/onboarding/file-check";

// contracts/documents-and-storage.md "File checks". The browser's claim and the file name never decide anything.
const JPG = [0xff, 0xd8, 0xff, 0xe0];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function bytes(head: number[], total = head.length): Uint8Array {
  const out = new Uint8Array(total);
  out.set(head);
  return out;
}
const text = (s: string) => new TextEncoder().encode(s);
const pdf = (body: string) => text(`%PDF-1.7\n${body}\n%%EOF`);

describe("file check", () => {
  it("the limit is exactly 4 MB", () => {
    expect(MAX_DOCUMENT_BYTES).toBe(4_194_304);
  });

  it("refuses an empty file", () => {
    expect(checkFile(new Uint8Array(0))).toEqual({ ok: false, code: "file.empty" });
  });

  it("accepts a file of exactly 4 194 304 bytes", () => {
    expect(checkFile(bytes(PNG, MAX_DOCUMENT_BYTES))).toEqual({ ok: true, contentType: "image/png", sizeBytes: MAX_DOCUMENT_BYTES });
  });

  it("refuses a file one byte over, for size", () => {
    expect(checkFile(bytes(PNG, MAX_DOCUMENT_BYTES + 1))).toEqual({ ok: false, code: "file.tooLarge" });
  });

  it("finds a JPG, a PNG and a PDF by their first bytes", () => {
    expect(checkFile(bytes(JPG, 100))).toMatchObject({ ok: true, contentType: "image/jpeg", sizeBytes: 100 });
    expect(checkFile(bytes(PNG, 100))).toMatchObject({ ok: true, contentType: "image/png" });
    expect(checkFile(pdf("1 0 obj << /Type /Page >> endobj"))).toMatchObject({ ok: true, contentType: "application/pdf" });
  });

  it("refuses a renamed file whatever its name or declared type: only the content counts", () => {
    expect(checkFile(text("MZ this is a program, renamed to scan.jpg"))).toEqual({ ok: false, code: "file.wrongType" });
    expect(checkFile(text("<html>hello</html>"))).toEqual({ ok: false, code: "file.wrongType" });
    expect(checkFile(text("GIF89a......"))).toEqual({ ok: false, code: "file.wrongType" });
    // Looks like a PDF only in the middle of the file.
    expect(checkFile(text("xx%PDF-1.4"))).toEqual({ ok: false, code: "file.wrongType" });
  });

  it("refuses a PNG or JPG whose start is cut short", () => {
    expect(checkFile(bytes([0x89, 0x50, 0x4e]))).toEqual({ ok: false, code: "file.wrongType" });
    expect(checkFile(bytes([0xff, 0xd8]))).toEqual({ ok: false, code: "file.wrongType" });
  });

  it("refuses an encrypted PDF", () => {
    expect(checkFile(pdf("1 0 obj << /Type /Page >> endobj\ntrailer << /Encrypt 5 0 R >>"))).toEqual({ ok: false, code: "file.unreadable" });
  });

  it("refuses a PDF with no page object", () => {
    expect(checkFile(pdf("1 0 obj << /Type /Catalog >> endobj"))).toEqual({ ok: false, code: "file.unreadable" });
    // /Pages is the page tree, not a page.
    expect(checkFile(pdf("2 0 obj << /Type /Pages /Count 0 >> endobj"))).toEqual({ ok: false, code: "file.unreadable" });
  });

  it("accepts a page object written with different spacing", () => {
    expect(checkFile(pdf("3 0 obj <</Type/Page/Parent 2 0 R>> endobj")).ok).toBe(true);
  });
});
