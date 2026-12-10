import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { KEEP_SIGNED_IN_SECONDS, SK_MODE_COOKIE, parseSessionMode, sessionCookieAttributes, skModeCookie } from "@/lib/auth/cookies";

// The library default that has to be undone (research R-12): 400 days, not HTTP-only.
const LIBRARY_DEFAULT = { path: "/", sameSite: "lax", httpOnly: false, maxAge: 400 * 24 * 60 * 60 } as const;

describe("session cookie lifetime (research R-07, R-12)", () => {
  it("has no expiry at all when 'Stay signed in' is not ticked", () => {
    const attrs = sessionCookieAttributes({ ...LIBRARY_DEFAULT, expires: new Date("2030-01-01") }, "session", { value: "abc", secure: true });
    expect(attrs.maxAge).toBeUndefined();
    expect(attrs.expires).toBeUndefined();
    expect("maxAge" in attrs).toBe(false);
  });

  it("is 30 days when ticked, replacing the library's 400 days", () => {
    const attrs = sessionCookieAttributes(LIBRARY_DEFAULT, "keep", { value: "abc", secure: true });
    expect(attrs.maxAge).toBe(2_592_000);
    expect(KEEP_SIGNED_IN_SECONDS).toBe(2_592_000);
    expect(attrs.expires).toBeUndefined();
  });

  it("is always HTTP-only, same-site lax and on every path", () => {
    for (const mode of ["session", "keep"] as const) {
      const attrs = sessionCookieAttributes(LIBRARY_DEFAULT, mode, { value: "abc", secure: false });
      expect(attrs).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
    }
    expect(sessionCookieAttributes(undefined, "session", { value: "abc", secure: false })).toMatchObject({ httpOnly: true, path: "/" });
  });

  it("is secure outside local development only", () => {
    expect(sessionCookieAttributes({}, "session", { value: "a", secure: true }).secure).toBe(true);
    expect(sessionCookieAttributes({}, "session", { value: "a", secure: false }).secure).toBe(false);
  });

  it("leaves a cookie that is being removed removed", () => {
    for (const mode of ["session", "keep"] as const) {
      expect(sessionCookieAttributes({ ...LIBRARY_DEFAULT, maxAge: 0 }, mode, { value: "", secure: true }).maxAge).toBe(0);
      expect(sessionCookieAttributes({ path: "/", maxAge: 0 }, mode, { value: "x", secure: true }).maxAge).toBe(0);
      expect(sessionCookieAttributes({ path: "/", maxAge: -1 }, mode, { value: "x", secure: true }).maxAge).toBe(-1);
      // an empty value is a removal even when the library sent no maxAge
      expect("maxAge" in sessionCookieAttributes({ path: "/" }, "session", { value: "", secure: true })).toBe(false);
    }
  });

  it("does not change the options it was given", () => {
    const input = { ...LIBRARY_DEFAULT };
    sessionCookieAttributes(input, "keep", { value: "x", secure: true });
    expect(input).toEqual(LIBRARY_DEFAULT);
  });
});

describe("the sk_mode cookie", () => {
  it("only an explicit 'keep' means ticked", () => {
    expect(parseSessionMode("keep")).toBe("keep");
    for (const v of ["session", "", "KEEP", "1", "true", undefined, null]) expect(parseSessionMode(v)).toBe("session");
  });

  it("follows the same lifetime rule as the session cookie", () => {
    expect(SK_MODE_COOKIE).toBe("sk_mode");
    const keep = skModeCookie("keep", true);
    const session = skModeCookie("session", true);
    expect(keep).toMatchObject({ name: "sk_mode", value: "keep" });
    expect(keep.attributes.maxAge).toBe(KEEP_SIGNED_IN_SECONDS);
    expect(session.value).toBe("session");
    expect("maxAge" in session.attributes).toBe(false);
    expect(keep.attributes.httpOnly).toBe(true);
  });
});

describe("Supabase stays on the server (research R-01)", () => {
  const walk = (dir: string, out: string[] = []): string[] => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full, out);
      else if (/\.(ts|tsx)$/.test(name)) out.push(full);
    }
    return out;
  };
  const files = walk(join(process.cwd(), "src")).map((file) => ({ file: file.replace(process.cwd(), "").replace(/\\/g, "/"), text: readFileSync(file, "utf8") }));

  it("only src/lib/auth/supabase.ts and the proxy's src/lib/auth/supabase-proxy.ts import a Supabase package", () => {
    const importing = files.filter((f) => /from\s+["']@supabase\//.test(f.text)).map((f) => f.file);
    expect(importing.sort()).toEqual(["/src/lib/auth/supabase-proxy.ts", "/src/lib/auth/supabase.ts"]);
  });

  it("the proxy file holds no secret key and is used by the proxy alone", () => {
    const proxyFile = files.find((f) => f.file === "/src/lib/auth/supabase-proxy.ts")!;
    expect(proxyFile.text).not.toMatch(/SECRET_KEY|getEnv|adminClient/);
    const users = files.filter((f) => /supabase-proxy["']/.test(f.text)).map((f) => f.file);
    expect(users).toEqual(["/src/proxy.ts"]);
  });

  it("no client component imports the Supabase clients, or anything marked server-only", () => {
    const clientFiles = files.filter((f) => /^\s*["']use client["']/.test(f.text));
    expect(clientFiles.length).toBeGreaterThan(5);
    const offenders = clientFiles.filter((f) => /from\s+["']@\/lib\/auth\/supabase(?:-proxy)?["']|from\s+["']\.{1,2}\/(?:lib\/auth\/)?supabase(?:-proxy)?["']|from\s+["']@\/lib\/env["']|from\s+["']@\/lib\/db\/client["']|from\s+["']server-only["']|import\s+["']server-only["']/.test(f.text));
    expect(offenders.map((f) => f.file)).toEqual([]);
  });

  it("the Supabase files are marked server-only", () => {
    const supabase = files.find((f) => f.file === "/src/lib/auth/supabase.ts")!;
    expect(supabase.text).toMatch(/import\s+["']server-only["']/);
  });
});
