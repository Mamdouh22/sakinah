import { eq, sql } from "drizzle-orm";
import { profiles, type Profile } from "@/lib/db/schema";
import type { AppDb } from "@/lib/db/types";

/**
 * Account repository (data-model.md `profiles`). Every lookup uses the stored form: the email in lower case, the
 * mobile number normalised (+201XXXXXXXXX). Sign-up writes the role `client` and nothing else: the role is not a
 * parameter of anything in this file (FR-007, research R-10).
 */

export type NewClientProfile = {
  /** The Supabase user id. */
  id: string;
  fullName: string;
  email: string;
  /** Normalised +201XXXXXXXXX. */
  mobile: string;
  preferredLanguage: "ar" | "en";
  termsAcceptedAt: Date;
};

export type InsertProfileResult = { ok: true } | { ok: false; clash: "email" | "mobile" | "unknown" };

export async function findProfileByEmail(db: AppDb, email: string): Promise<Profile | null> {
  const [row] = await db
    .select()
    .from(profiles)
    .where(sql`lower(${profiles.email}) = ${email.trim().toLowerCase()}`)
    .limit(1);
  return row ?? null;
}

export async function findProfileById(db: AppDb, id: string): Promise<Profile | null> {
  const [row] = await db.select().from(profiles).where(eq(profiles.id, id)).limit(1);
  return row ?? null;
}

export async function findProfileByMobile(db: AppDb, mobile: string): Promise<Profile | null> {
  const [row] = await db.select().from(profiles).where(eq(profiles.mobile, mobile)).limit(1);
  return row ?? null;
}

/** The constraint name of a unique violation (Postgres code 23505), looking through the driver's wrapper error. */
export function uniqueViolation(error: unknown): string | null {
  let current = error as { code?: unknown; constraint_name?: unknown; constraint?: unknown; cause?: unknown } | null | undefined;
  for (let depth = 0; depth < 4 && current; depth++) {
    if (current.code === "23505") {
      const name = current.constraint_name ?? current.constraint;
      return typeof name === "string" ? name : "unknown";
    }
    current = current.cause as typeof current;
  }
  return null;
}

/**
 * Inserts the profile of a new client. A unique index decides two people racing for one email or mobile number:
 * the loser gets `clash`, never an exception, so the caller can remove the new auth user and report the field.
 */
export async function insertClientProfile(db: AppDb, input: NewClientProfile): Promise<InsertProfileResult> {
  try {
    await db.insert(profiles).values({
      id: input.id,
      fullName: input.fullName,
      email: input.email.trim().toLowerCase(),
      mobile: input.mobile,
      role: "client",
      preferredLanguage: input.preferredLanguage,
      termsAcceptedAt: input.termsAcceptedAt,
    });
    return { ok: true };
  } catch (error) {
    const constraint = uniqueViolation(error);
    if (constraint === null) throw error;
    if (constraint.includes("mobile")) return { ok: false, clash: "mobile" };
    if (constraint.includes("email")) return { ok: false, clash: "email" };
    return { ok: false, clash: "unknown" };
  }
}

/**
 * Inserts the profile, and when that fails removes the auth user that was just made (data-model.md, "Creation order
 * and the failure case"). `deleteAuthUser` is passed in so tests can fake it.
 */
export async function insertClientProfileOrRemoveUser(
  db: AppDb,
  input: NewClientProfile,
  deleteAuthUser: (id: string) => Promise<void>,
): Promise<InsertProfileResult> {
  let result: InsertProfileResult;
  try {
    result = await insertClientProfile(db, input);
  } catch (error) {
    await deleteAuthUser(input.id);
    throw error;
  }
  if (!result.ok) await deleteAuthUser(input.id);
  return result;
}
