import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { decideAccess, resolveAccount, type AccountState, type CurrentAccount } from "@/lib/auth/guard-rules";
import { landingPathFor } from "@/lib/auth/landing";
import type { Role } from "@/lib/auth/roles";
import { appSessions, profiles } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "../db/harness";

/**
 * FR-020, FR-021, SC-005. Only the professional reaches the workspace; applicant and rejected accounts are sent to the
 * application page on every `pro/*` page; a change of status applies on the next request, with no sign-out.
 */
const PRO_DIR = join(process.cwd(), "src", "app", "[locale]", "(professional)", "pro");
const proPages = () =>
  readdirSync(PRO_DIR)
    .filter((name) => statSync(join(PRO_DIR, name)).isDirectory())
    .map((name) => ({ path: `/pro/${name}`, source: readFileSync(join(PRO_DIR, name, "page.tsx"), "utf8") }));

const account = (role: Role): CurrentAccount => ({ id: "11111111-1111-4111-8111-111111111111", fullName: "Mona Ali", role, sessionId: "22222222-2222-4222-8222-222222222222" });
const ok = (role: Role): AccountState => ({ kind: "ok", account: account(role) });

describe("requireProfessionalArea", () => {
  const guards = readFileSync(join(process.cwd(), "src", "lib", "auth", "guards.ts"), "utf8");

  it("is requireRole for the professional role and nothing more", () => {
    expect(guards).toMatch(/export function requireProfessionalArea\(path: string\): Promise<CurrentAccount> \{\s*return requireRole\(\["professional"\], path\);\s*\}/);
  });

  it("is called by every page under pro/, with that page's own path", () => {
    const pages = proPages();
    expect(pages.length).toBeGreaterThanOrEqual(8);
    for (const page of pages) expect(page.source, page.path).toContain(`requireProfessionalArea("${page.path}")`);
  });

  for (const role of ["applicant", "rejected"] as const) {
    it(`refuses a ${role} account on every pro page and sends it to the application page`, () => {
      for (const page of proPages()) {
        expect(decideAccess(ok(role), ["professional"], page.path, "ar"), page.path).toEqual({ action: "redirect", pathname: "/application" });
      }
      expect(landingPathFor(role)).toBe("/application");
    });
  }

  it("refuses a client and an admin too, each to their own landing path", () => {
    for (const page of proPages()) {
      expect(decideAccess(ok("client"), ["professional"], page.path, "en")).toEqual({ action: "redirect", pathname: landingPathFor("client") });
      expect(decideAccess(ok("admin"), ["professional"], page.path, "en")).toEqual({ action: "redirect", pathname: landingPathFor("admin") });
    }
  });

  it("lets the professional through on every page", () => {
    for (const page of proPages()) expect(decideAccess(ok("professional"), ["professional"], page.path, "ar"), page.path).toEqual({ action: "allow", account: account("professional") });
  });
});

describe("a status change applies on the next request, with no sign-out", () => {
  let t: TestDb;
  beforeAll(async () => {
    t = await createTestDb();
  });
  afterAll(async () => {
    await t.close();
  });
  beforeEach(async () => {
    await t.pg.exec("DELETE FROM auth.users");
  });

  const T0 = new Date("2026-12-14T08:00:00Z");
  const SESSION = "33333333-3333-4333-8333-333333333333";

  it("the same live session is refused as applicant, then let in once the role is professional, then refused again as rejected", async () => {
    const id = await t.createAuthUser("p@example.test");
    await t.db.insert(profiles).values({ id, fullName: "Mona Ali", email: "p@example.test", mobile: "+201012345678", role: "applicant", preferredLanguage: "ar", termsAcceptedAt: T0 });
    await t.db.insert(appSessions).values({ id: SESSION, accountId: id, keepSignedIn: false, createdAt: T0, lastSeenAt: T0 });
    const request = async (minutes: number) => decideAccess(await resolveAccount(t.db, new Date(T0.getTime() + minutes * 60_000), { userId: id, sessionId: SESSION }), ["professional"], "/pro/calendar", "ar");

    expect(await request(1)).toEqual({ action: "redirect", pathname: "/application" });
    await t.db.update(profiles).set({ role: "professional" }).where(eq(profiles.id, id));
    expect((await request(2)).action).toBe("allow");
    await t.db.update(profiles).set({ role: "rejected" }).where(eq(profiles.id, id));
    expect(await request(3)).toEqual({ action: "redirect", pathname: "/application" });
  });
});
