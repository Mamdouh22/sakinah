import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  accountTokens,
  appSessions,
  applicationDocuments,
  applicationVersions,
  notificationRecords,
  pendingUploads,
  professionalAccounts,
  professionalApplications,
  profiles,
  rateLimits,
  reviewDecisions,
  storageDeletions,
  availabilitySlots,
  weeklyDaysOff,
  availabilityClosures,
  bookingAttempts,
  bookingContinuations,
  bookings,
} from "@/lib/db/schema";
import { getTableColumns } from "drizzle-orm";
import { createTestDb, testMigrationNames, type TestDb } from "./harness";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

const NOW = new Date("2026-12-10T10:00:00Z");

async function addProfile(overrides: Partial<typeof profiles.$inferInsert> = {}) {
  const id = overrides.id ?? (await t.createAuthUser());
  const n = Math.floor(Math.random() * 1e8);
  const row = {
    id,
    fullName: "Mona Ahmed",
    email: `p${n}@example.test`,
    mobile: `+2010${String(n).padStart(8, "0")}`,
    role: "client" as const,
    preferredLanguage: "ar",
    termsAcceptedAt: NOW,
    ...overrides,
  };
  await t.db.insert(profiles).values(row);
  return row;
}

/** Runs a statement that must fail and returns the database's own message. */
async function failure(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    // Drizzle wraps the driver error; the useful text is in the cause.
    const e = error as { message?: string; cause?: { message?: string } };
    return `${e.message ?? ""} ${e.cause?.message ?? ""}`;
  }
  throw new Error("expected the statement to fail");
}

describe("migrations", () => {
  it("run in order in the test database, and the cron file is left out", () => {
    expect(testMigrationNames()).toEqual(["0000_accounts_tables", "0001_constraints_rls", "0004_account_status_values", "0005_onboarding_tables", "0006_onboarding_constraints_rls", "0008_availability_tables", "0009_availability_constraints_rls", "0010_professional_booking_settings", "0011_bookings", "0012_booking_attempts_continuations", "0013_booking_constraints"]);
  });
});

describe("profiles.mobile (check constraint)", () => {
  it("accepts a normalised Egyptian mobile", async () => {
    await expect(addProfile({ mobile: "+201012345670" })).resolves.toBeTruthy();
    await expect(addProfile({ mobile: "+201512345671" })).resolves.toBeTruthy();
  });

  it.each(["0101234567", "+201312345678", "01012345678", "+20101234567", "+2010123456789", "+201012345a78", " +201012345678"])("rejects %s", async (mobile) => {
    expect(await failure(addProfile({ mobile }))).toMatch(/profiles_mobile_pattern_check/);
  });
});

describe("profiles.preferred_language (check constraint)", () => {
  it("accepts ar and en and rejects fr", async () => {
    await addProfile({ preferredLanguage: "ar" });
    await addProfile({ preferredLanguage: "en" });
    expect(await failure(addProfile({ preferredLanguage: "fr" }))).toMatch(/profiles_preferred_language_check/);
  });
});

describe("uniqueness", () => {
  it("refuses a second profile with the same email in any letter case", async () => {
    await addProfile({ email: "same.person@example.test" });
    expect(await failure(addProfile({ email: "Same.Person@Example.TEST" }))).toMatch(/profiles_email_lower_key/);
    expect(await failure(addProfile({ email: "SAME.PERSON@EXAMPLE.TEST" }))).toMatch(/profiles_email_lower_key/);
  });

  it("refuses a second profile with the same mobile", async () => {
    await addProfile({ mobile: "+201011112222" });
    expect(await failure(addProfile({ mobile: "+201011112222" }))).toMatch(/profiles_mobile_key/);
  });

  it("refuses a second token with the same hash", async () => {
    const owner = await addProfile();
    const row = { accountId: owner.id, purpose: "confirm_email" as const, tokenHash: "h".repeat(64), expiresAt: NOW };
    await t.db.insert(accountTokens).values(row);
    expect(await failure(t.db.insert(accountTokens).values(row))).toMatch(/account_tokens_token_hash_key/);
  });

  it("refuses two rate-limit rows for one bucket and key, but allows the same key in another bucket", async () => {
    const row = { bucket: "signin_identifier", keyHash: "k1", failures: 1, windowStartedAt: NOW };
    await t.db.insert(rateLimits).values(row);
    expect(await failure(t.db.insert(rateLimits).values(row))).toMatch(/rate_limits_pkey/);
    await expect(t.db.insert(rateLimits).values({ ...row, bucket: "signin_origin" })).resolves.toBeTruthy();
  });
});

describe("the account role", () => {
  it("is one of client, professional or admin, and has no default", async () => {
    for (const role of ["client", "professional", "admin"] as const) await addProfile({ role });
    expect(await failure(addProfile({ role: "owner" as never }))).toMatch(/account_role|invalid input value/);
    const id = await t.createAuthUser();
    expect(await failure(t.pg.query(`INSERT INTO profiles (id, full_name, email, mobile, preferred_language, terms_accepted_at) VALUES ($1, 'A B', 'x@example.test', '+201099999999', 'ar', now())`, [id]))).toMatch(/role/);
  });
});

describe("deleting the auth user", () => {
  it("removes the profile, its tokens and its sessions", async () => {
    const owner = await addProfile();
    await t.db.insert(accountTokens).values({ accountId: owner.id, purpose: "reset_password", tokenHash: `cascade-${owner.id}`, expiresAt: NOW });
    await t.db.insert(appSessions).values({ id: crypto.randomUUID(), accountId: owner.id, keepSignedIn: false });
    const count = async (table: string) => (await t.pg.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table} WHERE ${table === "profiles" ? "id" : "account_id"} = $1`, [owner.id])).rows[0].n;
    expect([await count("profiles"), await count("account_tokens"), await count("app_sessions")]).toEqual([1, 1, 1]);

    await t.pg.query("DELETE FROM auth.users WHERE id = $1", [owner.id]);
    expect([await count("profiles"), await count("account_tokens"), await count("app_sessions")]).toEqual([0, 0, 0]);
  });

  it("is also what removes a profile with no sessions or tokens", async () => {
    const owner = await addProfile();
    await t.pg.query("DELETE FROM auth.users WHERE id = $1", [owner.id]);
    expect((await t.pg.query("SELECT 1 FROM profiles WHERE id = $1", [owner.id])).rows).toHaveLength(0);
  });
});

describe("row security", () => {
  it("is on for all eighteen reviewed tables through slice 005, with no policies", async () => {
    const rows = (await t.pg.query<{ relname: string; relrowsecurity: boolean }>(
      `SELECT c.relname, c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' ORDER BY c.relname`,
    )).rows;
    expect(rows.map((r) => r.relname)).toEqual([
      "account_tokens",
      "app_sessions",
      "application_documents",
      "application_versions",
      "availability_closures",
      "availability_slots",
      "booking_attempts",
      "booking_continuations",
      "bookings",
      "notification_records",
      "pending_uploads",
      "professional_accounts",
      "professional_applications",
      "profiles",
      "rate_limits",
      "review_decisions",
      "storage_deletions",
      "weekly_days_off",
    ]);
    expect(rows.every((r) => r.relrowsecurity)).toBe(true);
    expect((await t.pg.query("SELECT 1 FROM pg_policies WHERE schemaname = 'public'")).rows).toHaveLength(0);
  });
});

describe("no credentials in these tables (FR-019)", () => {
  it("has no password or other credential column", async () => {
    const columns = (await t.pg.query<{ table_name: string; column_name: string }>(
      `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position`,
    )).rows;
    expect(columns.length).toBeGreaterThan(20);
    const suspicious = columns.filter((c) => /pass|pwd|credential|secret|salt|otp|pin\b/i.test(c.column_name) && !(c.table_name === "booking_continuations" && c.column_name === "secret_hash"));
    expect(suspicious).toEqual([]);
    // Exact hash-only allowlist: links, capabilities and rate-limit keys; never raw secrets/passwords.
    expect(columns.filter((c) => /hash/.test(c.column_name)).map((c) => `${c.table_name}.${c.column_name}`).sort()).toEqual(["account_tokens.token_hash", "booking_attempts.capability_hash", "booking_continuations.secret_hash", "rate_limits.key_hash"]);
  });

  it("the Drizzle definitions list the same columns as the database", async () => {
    const defined = [
      profiles,
      accountTokens,
      appSessions,
      rateLimits,
      professionalApplications,
      applicationVersions,
      applicationDocuments,
      reviewDecisions,
      professionalAccounts,
      pendingUploads,
      notificationRecords,
      storageDeletions,
      availabilitySlots,
      weeklyDaysOff,
      availabilityClosures,
      bookingAttempts,
      bookingContinuations,
      bookings,
    ].flatMap((table) => Object.values(getTableColumns(table)).map((c) => c.name));
    const actual = (await t.pg.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_schema = 'public'`)).rows.map((r) => r.column_name);
    expect(actual.sort()).toEqual(defined.sort());
  });
});
