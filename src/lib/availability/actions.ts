"use server";

import { requireProfessionalArea } from "@/lib/auth/guards";
import { now } from "@/lib/auth/clock";
import { db } from "@/lib/db/client";
import { addSlotCore, blockSlotCore, deleteSlotCore, unblockSlotCore, type ActionDeps, type AddSlotResult, type ChangeSlotResult } from "./slot-actions";

/**
 * Server actions of the availability slice (contracts/server-actions.md). The browser calls these. Each one starts with
 * `requireProfessionalArea` (FR-015): an applicant, rejected or signed-out visitor is redirected before anything is read.
 * The account then comes from the session, never from the input; the cores in `slot-actions.ts` check ownership and
 * confirmed-session protection and call the shared rules.
 */

async function deps(path: string): Promise<ActionDeps> {
  const account = await requireProfessionalArea(path);
  return { db: db(), now, account: { id: account.id, role: account.role } };
}

export async function addSlot(input: Record<string, unknown>): Promise<AddSlotResult> {
  return addSlotCore(await deps("/pro/hours"), input ?? {});
}

export async function deleteSlot(input: Record<string, unknown>): Promise<ChangeSlotResult> {
  return deleteSlotCore(await deps("/pro/hours"), input ?? {});
}

export async function blockSlot(input: Record<string, unknown>): Promise<ChangeSlotResult> {
  return blockSlotCore(await deps("/pro/hours"), input ?? {});
}

export async function unblockSlot(input: Record<string, unknown>): Promise<ChangeSlotResult> {
  return unblockSlotCore(await deps("/pro/hours"), input ?? {});
}
