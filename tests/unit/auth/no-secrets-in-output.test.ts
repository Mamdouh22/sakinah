import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { log, logError, redactText, safeFields } from "@/lib/log";

// FR-038, research R-15. Made-up values: none of them is a real password or token.
const PASSWORD = "Sup3r-Secret-Pa55word";
const TOKEN = "dGhpcy1pcy1hLXRlc3QtdG9rZW4tbm90LXJlYWw";
const TOKEN_URL = `http://localhost:3000/en/reset-password?token=${TOKEN}`;
const CONFIRM_URL = `http://localhost:3000/confirm-email?token=${TOKEN}`;

let lines: string[];

beforeEach(() => {
  lines = [];
  const grab = (...args: unknown[]) => void lines.push(args.map(String).join(" "));
  vi.spyOn(console, "log").mockImplementation(grab);
  vi.spyOn(console, "error").mockImplementation(grab);
  vi.spyOn(console, "warn").mockImplementation(grab);
  vi.spyOn(console, "info").mockImplementation(grab);
});
afterEach(() => vi.restoreAllMocks());

const everything = () => lines.join("\n");
const clean = (text: string) => {
  for (const secret of [PASSWORD, TOKEN, TOKEN_URL, CONFIRM_URL]) expect(text).not.toContain(secret);
};

describe("the logger (src/lib/log.ts)", () => {
  it("drops keys that could hold a secret", () => {
    log("sign_in_failed", { password: PASSWORD, newPassword: PASSWORD, token: TOKEN, resetToken: TOKEN, secret: "x", Authorization: "Bearer abc", cookie: "a=b", apiKey: "k", reason: "wrong" });
    expect(lines).toHaveLength(1);
    const entry = JSON.parse(lines[0]);
    expect(entry).toEqual({ event: "sign_in_failed", reason: "wrong" });
    clean(everything());
  });

  it("replaces anything shaped like an emailed link, in any field", () => {
    log("email_sent", { link: TOKEN_URL, note: `opened ${CONFIRM_URL} today`, nested: { url: TOKEN_URL }, list: [CONFIRM_URL] });
    clean(everything());
    expect(everything()).toContain("[REDACTED]");
  });

  it("replaces a bare token parameter", () => {
    expect(redactText(`GET /x?token=${TOKEN}&a=1`)).toBe("GET /x?token=[REDACTED]&a=1");
    expect(redactText("nothing to hide")).toBe("nothing to hide");
  });

  it("clean up an error: only its name and code, never its message", () => {
    const error = Object.assign(new Error(`failed for ${PASSWORD} at ${TOKEN_URL}`), { code: "23505" });
    logError("profile_insert_failed", error, { password: PASSWORD });
    clean(everything());
    expect(JSON.parse(lines[0])).toEqual({ event: "profile_insert_failed", error: "Error", code: "23505" });
  });

  it("copes with odd values", () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(() => log("odd", { circular, fn: () => PASSWORD, sym: Symbol("x"), date: new Date(0), nothing: undefined })).not.toThrow();
    clean(everything());
    expect(safeFields({ a: 1, b: "x", c: null })).toEqual({ a: 1, b: "x", c: null });
  });
});

// Every auth core that exists is listed here when it is added (sign-up, sign-in, reset, confirm). Each is called with a
// password, a token and a token URL while the console and the logger are watched, and nothing may appear in any
// output or returned error. No auth core exists yet at the end of Stage 2.
export const AUTH_CORES_CHECKED_IN_USER_STORIES: string[] = [];

describe("source scan", () => {
  function walk(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full, out);
      else if (/\.(ts|tsx)$/.test(name)) out.push(full);
    }
    return out;
  }

  it("files under src/lib/auth/ never call console.* directly", () => {
    const offenders = walk(join(process.cwd(), "src", "lib", "auth")).filter((file) => /\bconsole\s*\./.test(readFileSync(file, "utf8")));
    expect(offenders).toEqual([]);
  });

  it("only src/lib/log.ts and the migration script write to the console in server code under src/lib", () => {
    const offenders = walk(join(process.cwd(), "src", "lib"))
      .filter((file) => /\bconsole\s*\./.test(readFileSync(file, "utf8")))
      .map((file) => file.replace(process.cwd(), "").replace(/\\/g, "/"));
    expect(offenders).toEqual(["/src/lib/log.ts"]);
  });
});
