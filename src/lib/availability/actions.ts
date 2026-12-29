"use server";

import { requireProfessionalArea } from "@/lib/auth/guards";
import { now } from "@/lib/auth/clock";
import { db } from "@/lib/db/client";
import { addClosureCore, removeClosureCore, setWeeklyDaysOffCore, type AddClosureActionResult, type RemoveClosureActionResult, type SetWeeklyDaysOffActionResult } from "./closure-actions";
import { loadMonthCore, type LoadMonthResult } from "./month-heat";
import { addSlotCore, blockSlotCore, deleteSlotCore, loadWeekCore, unblockSlotCore, type ActionDeps, type AddSlotResult, type ChangeSlotResult, type LoadWeekResult } from "./slot-actions";

/**
 * Server actions of the availability slice (contracts/server-actions.md). The browser calls these. Each one starts with
 * `requireProfessionalArea` (FR-015): an applicant, rejected or signed-out visitor is redirected before anything is read.
 * The account then comes from the session, never from the input; the cores in `slot-actions.ts` check ownership and
 * confirmed-session protection and call the shared rules.
 */

async function deps(path: string): Promise<ActionDeps> {
  const account = await requireProfessionalArea(path);
  // Pass the clock source through; protected writers sample it only after acquiring their parent-row gate.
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

/** FR-008, FR-009: the full new weekly day-off set. Refused whole, naming the dates, if it would cover a booked session. */
export async function setWeeklyDaysOff(input: Record<string, unknown>): Promise<SetWeeklyDaysOffActionResult> {
  return setWeeklyDaysOffCore(await deps("/pro/hours/closures"), input ?? {});
}

/** FR-010, FR-011: a one-off day off or block. Refused whole, with the count, if it would cover a booked session. */
export async function addClosure(input: Record<string, unknown>): Promise<AddClosureActionResult> {
  return addClosureCore(await deps("/pro/hours/closures"), input ?? {});
}

/** SC-006: removes the caller's own closure. Never refused for protection. */
export async function removeClosure(input: Record<string, unknown>): Promise<RemoveClosureActionResult> {
  return removeClosureCore(await deps("/pro/hours/closures"), input ?? {});
}

/** Read only: the signed-in professional's own week, for the week grid's previous and next buttons. */
export async function loadWeek(input: Record<string, unknown>): Promise<LoadWeekResult> {
  return loadWeekCore(await deps("/pro/hours"), input ?? {});
}

/** Read only: the signed-in professional's own month, for the calendar heat widget (FR-018). */
export async function loadMonth(input: Record<string, unknown>): Promise<LoadMonthResult> {
  return loadMonthCore(await deps("/pro/hours"), input ?? {});
}
