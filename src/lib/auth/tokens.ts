import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, or } from "drizzle-orm";
import { accountTokens, bookingContinuations, profiles } from "@/lib/db/schema";
import type { AppDb } from "@/lib/db/types";

/**
 * Pure part of the single-use links (research R-05, data-model.md `account_tokens`).
 * The raw token goes into the email link only. Only its SHA-256 hash is ever stored.
 */
export const TOKEN_PURPOSES = ["confirm_email", "reset_password"] as const;
export type TokenPurpose = (typeof TOKEN_PURPOSES)[number];

const HOUR_MS = 60 * 60 * 1000;

/** How long a link works, by purpose: confirmation 24 hours, reset 1 hour. */
export const TOKEN_LIFETIME_MS: Record<TokenPurpose, number> = {
  confirm_email: 24 * HOUR_MS,
  reset_password: 1 * HOUR_MS,
};

/** 32 random bytes as base64url (43 characters, URL safe). */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

/** SHA-256 of the token, as lower case hex. The stable value that is stored and looked up. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function expiryFor(purpose: TokenPurpose, now: Date): Date {
  return new Date(now.getTime() + TOKEN_LIFETIME_MS[purpose]);
}

/** A token is valid while `now` is before `expiresAt`. At the exact expiry time it is already expired. */
export function isExpired(expiresAt: Date, now: Date): boolean {
  return now.getTime() >= expiresAt.getTime();
}

/** What gets stored for a new token: never the raw token. */
export function newToken(purpose: TokenPurpose, now: Date): { token: string; tokenHash: string; expiresAt: Date } {
  const token = generateToken();
  return { token, tokenHash: hashToken(token), expiresAt: expiryFor(purpose, now) };
}

/* ---- Storage (T043). The functions above are pure; the ones below read and write `account_tokens`. ---- */

/** A link is never longer than this (43 characters are issued). Anything longer is refused before it reaches the database. */
const MAX_TOKEN_LENGTH = 200;

function usable(token: unknown): token is string {
  return typeof token === "string" && token.length > 0 && token.length <= MAX_TOKEN_LENGTH;
}

/**
 * Creates a token for the account and deletes the older unused tokens of the same purpose in the same transaction
 * (newer replaces older). Returns the raw token, which goes into the email link and is never stored.
 */
export async function issueToken(db: AppDb, accountId: string, purpose: TokenPurpose, now: Date): Promise<string> {
  return (await db.transaction((tx) => issueTokenInTransaction(tx, accountId, purpose, now))).token;
}

/** Profile → ordered token rows → ordered continuation rows, shared by every token writer. */
async function lockAccountTokens(tx: AppDb, accountId: string, continuationId?: string) {
  await tx.select({ id: profiles.id }).from(profiles).where(eq(profiles.id, accountId)).for("no key update");
  await tx.select({ id: accountTokens.id }).from(accountTokens).where(eq(accountTokens.accountId, accountId)).orderBy(accountTokens.id).for("update");
  await tx.select({ id: bookingContinuations.id }).from(bookingContinuations)
    .where(continuationId ? or(eq(bookingContinuations.signupAccountId, accountId), eq(bookingContinuations.id, continuationId)) : eq(bookingContinuations.signupAccountId, accountId))
    .orderBy(bookingContinuations.id).for("update");
}

/** The caller binds the returned exact ID in this same transaction, before mail is queued. */
export async function issueTokenInTransaction(tx: AppDb, accountId: string, purpose: TokenPurpose, now: Date, continuationId?: string) {
  await lockAccountTokens(tx, accountId, continuationId);
  const { token, tokenHash, expiresAt } = newToken(purpose, now);
  await tx.delete(accountTokens)
    .where(and(eq(accountTokens.accountId, accountId), eq(accountTokens.purpose, purpose), isNull(accountTokens.usedAt)));
  const [row] = await tx.insert(accountTokens).values({ accountId, purpose, tokenHash, expiresAt, createdAt: now }).returning({ id: accountTokens.id });
  return { token, tokenId: row.id, accountId };
}

/**
 * Uses the token once, atomically: `UPDATE … WHERE used_at IS NULL AND expires_at > now RETURNING`. Two clicks cannot
 * both succeed, and an expired, used, replaced or unknown token returns null (all look the same to the person).
 */
export async function consumeToken(db: AppDb, token: unknown, purpose: TokenPurpose, now: Date) {
  const consumed = await consumeTokenWithContext(db, token, purpose, now);
  return consumed ? { accountId: consumed.accountId } : null;
}

/** Exact identity handoff for confirmation; ordinary token callers retain their original result shape. */
export async function consumeTokenWithContext(db: AppDb, token: unknown, purpose: TokenPurpose, now: Date) {
  if (!usable(token)) return null;
  return db.transaction(async (tx) => {
    const [hint] = await tx.select({ accountId: accountTokens.accountId }).from(accountTokens).where(and(eq(accountTokens.tokenHash, hashToken(token)), eq(accountTokens.purpose, purpose)));
    if (!hint) return null;
    await lockAccountTokens(tx, hint.accountId);
    const rows = await tx
    .update(accountTokens)
    .set({ usedAt: now })
    .where(
      and(
        eq(accountTokens.tokenHash, hashToken(token)),
        eq(accountTokens.purpose, purpose),
        isNull(accountTokens.usedAt),
        gt(accountTokens.expiresAt, now),
      ),
    )
    .returning({ accountId: accountTokens.accountId, tokenId: accountTokens.id });
    const consumed = rows[0];
    if (!consumed) return null;
    const [continuation] = purpose === "confirm_email" ? await tx.update(bookingContinuations)
      .set({ confirmationConsumedAt: now, updatedAt: now })
      .where(and(eq(bookingContinuations.confirmationTokenId, consumed.tokenId), eq(bookingContinuations.signupAccountId, consumed.accountId), eq(bookingContinuations.state, "pending")))
      .returning({ id: bookingContinuations.id, locale: bookingContinuations.locale }) : [];
    return { ...consumed, ...(continuation ? { continuation } : {}) };
  });
}

/** Whether the token could be used right now. Reads only: opening a link does not use it (research R-05). */
export async function isTokenUsable(db: AppDb, token: unknown, purpose: TokenPurpose, now: Date): Promise<boolean> {
  if (!usable(token)) return false;
  const rows = await db
    .select({ id: accountTokens.id })
    .from(accountTokens)
    .where(
      and(
        eq(accountTokens.tokenHash, hashToken(token)),
        eq(accountTokens.purpose, purpose),
        isNull(accountTokens.usedAt),
        gt(accountTokens.expiresAt, now),
      ),
    )
    .limit(1);
  return rows.length > 0;
}
