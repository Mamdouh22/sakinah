import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * SC-010: the only channel is email. No SMS or WhatsApp provider package, code path or translation key exists in
 * package.json, src/ or messages/. A mobile number is an identifier and a sign-in key, never a delivery address.
 */

const root = process.cwd();

// Provider names and the words of a text-message channel. "sms" and "otp" are matched as whole words or name parts, so
// ordinary words (for example "forms") never trip it.
const PROVIDERS = /twilio|vonage|nexmo|messagebird|infobip|plivo|sinch|clickatell|textlocal|msg91|unifonic|4jawaly|mobishastra|whatsapp|wa\.me|api\.whatsapp/i;
const CAMEL_SMS = /[a-z]Sms(?![a-z])/; // sendSms, bulkSms (case-sensitive, so "prisms" is fine)
const SMS = /(?<![a-z])sms(?![a-z])|short[ _-]?message|text[ _-]?message|(?<![a-z])otp(?![a-z])|one[ _-]?time[ _-]?(?:code|password|passcode)/i;

const forbidden = (text: string) => PROVIDERS.test(text) || SMS.test(text) || CAMEL_SMS.test(text);

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(tsx?|mjs|js|jsx|json|css)$/.test(name)) out.push(full);
  }
  return out;
}

const rel = (file: string) => relative(root, file).split("\\").join("/");

describe("no SMS or WhatsApp channel (SC-010)", () => {
  it("has no provider package in package.json", () => {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as Record<string, Record<string, string> | undefined>;
    const names = [...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {}), ...Object.keys(pkg.optionalDependencies ?? {})];
    expect(names.length).toBeGreaterThan(5);
    expect(names.filter((n) => forbidden(n))).toEqual([]);
  });

  it("has no provider or text-message code path under src/", () => {
    const files = walk(join(root, "src"));
    expect(files.length).toBeGreaterThan(20);
    const hits: string[] = [];
    for (const file of files) {
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (forbidden(line)) hits.push(`${rel(file)}:${i + 1}`);
        });
    }
    expect(hits).toEqual([]);
  });

  it("has no SMS or WhatsApp translation key or wording in messages/", () => {
    const files = readdirSync(join(root, "messages")).filter((f) => f.endsWith(".json"));
    expect(files.sort()).toEqual(["ar.json", "en.json"]);
    const hits: string[] = [];
    for (const f of files) {
      const text = readFileSync(join(root, "messages", f), "utf8");
      text.split("\n").forEach((line, i) => {
        // Arabic wording for the same channels: رسالة نصية (text message), واتساب (WhatsApp), رمز التحقق (verification code).
        if (forbidden(line) || /رسائل? نصية|واتس ?اب|رمز التحقق|كود التحقق/.test(line)) hits.push(`messages/${f}:${i + 1}`);
      });
    }
    expect(hits).toEqual([]);
  });

  it("the check itself recognises the things it forbids", () => {
    for (const bad of ["twilio", "@vonage/server-sdk", "whatsapp-web.js", "sendSms(", "sms_code", "OTP", "one-time code"]) {
      expect(forbidden(bad), bad).toBe(true);
    }
    for (const fine of ["forms", "transform", "resend", "email", "mobile"]) {
      expect(forbidden(fine), fine).toBe(false);
    }
  });
});
