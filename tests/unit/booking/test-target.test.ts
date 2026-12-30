import { describe, expect, it, vi } from "vitest";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { validateLocalResolution, validateTestDatabaseTarget, validateTestProviderTarget, validateTestRunConfiguration } from "@/lib/db/test-target";

const db = (value = "postgresql://postgres:secret@localhost:5433/sakinah_test") => ({ SAKINAH_TEST_DATABASE_URL: value });
const providers = {
  SAKINAH_TEST_SUPABASE_PROJECT_REF: "abcdefghijklmnopqrst",
  SAKINAH_TEST_SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
  SAKINAH_TEST_SUPABASE_PUBLISHABLE_KEY: "publishable-test",
  SAKINAH_TEST_SUPABASE_SECRET_KEY: "secret-test",
  SAKINAH_TEST_RATE_LIMIT_HMAC_SECRET: "x".repeat(40),
};

describe("T010 offline test target guard", () => {
  it.each([
    ["missing", {}],
    ["remote host", db("postgresql://postgres:secret@evil.example:5433/sakinah_test")],
    ["wrong database", db("postgresql://postgres:secret@localhost:5433/postgres")],
    ["wrong port", db("postgresql://postgres:secret@localhost:5432/sakinah_test")],
    ["encoded host", db("postgresql://postgres:secret@%6cocalhost:5433/sakinah_test")],
    ["encoded database", db("postgresql://postgres:secret@localhost:5433/%73akinah_test")],
    ["wrong role", db("postgresql://someone:secret@localhost:5433/sakinah_test")],
    ["query override", db("postgresql://postgres:secret@localhost:5433/sakinah_test?host=evil.example")],
    ["fragment", db("postgresql://postgres:secret@localhost:5433/sakinah_test#x")],
    ["placeholder", db("YOUR_DATABASE_URL")],
    ["production-equivalent", { ...db(), DATABASE_URL: "postgresql://postgres:other@127.0.0.1:5433/other" }],
    ["malformed production comparison", { ...db(), DATABASE_DIRECT_URL: "not a url" }],
  ] as const)("rejects %s without revealing values", (_case, source) => {
    const secret = "secret";
    try { validateTestDatabaseTarget(source); throw new Error("accepted"); }
    catch (error) {
      expect((error as Error).message).not.toContain(secret);
      expect((error as Error).message).not.toContain("evil.example");
      expect((error as Error).message).toMatch(/Test target rejected/);
    }
  });

  it("accepts the approved local endpoint and returns only its target metadata", () => {
    expect(validateTestDatabaseTarget(db())).toMatchObject({ host: "localhost", port: 5433, database: "sakinah_test", user: "postgres" });
  });

  it("rejects localhost DNS results that include a non-loopback address", async () => {
    const resolver = vi.fn().mockResolvedValue([{ address: "127.0.0.1" }, { address: "192.0.2.1" }]);
    await expect(validateLocalResolution(validateTestDatabaseTarget(db()), resolver as never)).rejects.toThrow("localhost resolved outside loopback");
    expect(resolver).toHaveBeenCalledOnce();
  });

  it("accepts only a complete isolated provider configuration, with no client creation or network call", () => {
    expect(validateTestProviderTarget(providers)).toMatchObject({ projectRef: "abcdefghijklmnopqrst", url: "https://abcdefghijklmnopqrst.supabase.co" });
    expect(() => validateTestProviderTarget({ ...providers, SAKINAH_TEST_SUPABASE_URL: "https://differentproject.supabase.co" })).toThrow("not one Supabase project origin");
    expect(() => validateTestProviderTarget({ ...providers, SUPABASE_URL: providers.SAKINAH_TEST_SUPABASE_URL })).toThrow("configuration is mixed");
    expect(() => validateTestProviderTarget({ ...providers, SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co" })).toThrow("configuration is mixed");
    expect(() => validateTestProviderTarget({ ...providers, SAKINAH_TEST_SUPABASE_PROJECT_REF: undefined })).toThrow("SAKINAH_TEST_SUPABASE_PROJECT_REF missing");
    expect(() => validateTestProviderTarget({ ...providers, SAKINAH_TEST_SUPABASE_SECRET_KEY: undefined })).toThrow("SAKINAH_TEST_SUPABASE_SECRET_KEY missing");
  });

  it("rejects missing provider/mail configuration before any provider could be constructed", () => {
    expect(() => validateTestRunConfiguration({ ...db(), ...providers, EMAIL_TRANSPORT: "resend", RESEND_API_KEY: "nonempty" })).toThrow("dev-file");
    expect(() => validateTestRunConfiguration({ ...db(), EMAIL_TRANSPORT: "dev-file" })).toThrow("SAKINAH_TEST_SUPABASE_PROJECT_REF missing");
  });

  it("puts preflight before both fresh server paths and excludes the production gallery server from Stage 1A runs", async () => {
    const config = await readFile(resolve(process.cwd(), "playwright.config.ts"), "utf8");
    expect(config.indexOf("validateTestRunConfiguration(process.env)")).toBeLessThan(config.indexOf("webServer:"));
    expect(config.match(/reuseExistingServer:\s*false/g)).toHaveLength(2);
    expect(config).toContain("runsGallery && !runs005");
  });

  it("checks the app physical connection before every statement and transaction and disables replacement connections", async () => {
    const source = await readFile(resolve(process.cwd(), "src/lib/db/client.ts"), "utf8");
    expect(source).toContain("const guardedClient = new Proxy(sql");
    expect(source).toContain("return Reflect.get(client, property, receiver)");
    expect(source).toContain("await inspectTestDatabaseIdentity(connection)");
    expect(source).toContain("const pending = Reflect.apply(connection.unsafe, connection, args)");
    expect(source).toContain("connectionLost = true");
    expect(source).toContain("void sql.end({ timeout: 0 })");
    expect(source.indexOf("await inspectTestDatabaseIdentity(connection)")).toBeLessThan(source.indexOf("const pending = Reflect.apply(connection.unsafe, connection, args)"));
    expect(source).toContain("max: 1");
  });

  it("retains a sanitized run cleanup receipt and removes only that run mailbox after exact resource cleanup", async () => {
    const teardown = await readFile(resolve(process.cwd(), "tests/e2e/support/global-teardown.ts"), "utf8");
    const accounts = await readFile(resolve(process.cwd(), "tests/e2e/support/accounts.ts"), "utf8");
    const proxy = await readFile(resolve(process.cwd(), "src/lib/auth/supabase-proxy.ts"), "utf8");
    expect(teardown).toContain('kind: "cleanup"');
    expect(teardown).toContain('outcome: "complete"');
    expect(teardown).toContain("await cleanupRunSchemas(process.env, setup.appSchema, setup.authSchema)");
    expect(teardown).toContain("await rm(mailbox, { recursive: true, force: true })");
    expect(teardown).toContain("await rename(temporaryEvidence, ledger)");
    expect(accounts).toContain("exact local Auth stand-in set did not match run-owned IDs");
    expect(accounts).toContain("exact run-owned storage set did not match requested paths");
    expect(accounts).toContain("run ownership ledger contains an invalid resource record");
    expect(proxy).toContain("validateTestProviderTarget(process.env)");
    expect(proxy).toContain("url = test.url");
    expect(proxy).toContain("key = test.publishableKey");
    expect(proxy).not.toContain("catch {\n      return []");
  });
});
