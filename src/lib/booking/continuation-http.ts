import "server-only";
import { cookies } from "next/headers";
import { getEnv } from "@/lib/env";
import { getAccountState } from "@/lib/auth/guards";
import { serverClient } from "@/lib/auth/supabase";
import { bookingIdIsValid, capabilityHash } from "./access";
import { continuationCookie, type ContinuationAuthority, type VerifiedClient } from "./continuation";
import { makeConfirmationProof, parseConfirmationProof } from "./continuation-proof";

/** A successful exact token consumption can carry its context to a second browser, without moving the guest secret. */
export function confirmationProof(accountId: string, tokenId: string, id: string) {
  return makeConfirmationProof(accountId, tokenId, id, getEnv().RATE_LIMIT_HMAC_SECRET);
}
export async function continuationAuthority(id: unknown): Promise<ContinuationAuthority | null> {
  if (!bookingIdIsValid(id)) return null;
  const value = (await cookies()).get(continuationCookie(id))?.value;
  const secretHash = capabilityHash(value);
  if (secretHash) return { id, secretHash };
  if (!value) return null;
  return parseConfirmationProof(id, value, getEnv().RATE_LIMIT_HMAC_SECRET);
}
export async function verifiedContinuationClient(): Promise<VerifiedClient | null> {
  const state = await getAccountState();
  if (state.kind !== "ok" || state.account.role !== "client") return null;
  const { data, error } = await (await serverClient()).auth.getUser();
  if (error || data.user?.id !== state.account.id || !data.user.email_confirmed_at || !data.user.email) return null;
  return { accountId: state.account.id, role: state.account.role, verified: true, email: data.user.email };
}
