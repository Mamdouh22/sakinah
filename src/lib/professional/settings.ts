import "server-only";
import { and, eq } from "drizzle-orm";
import type { AppDb } from "@/lib/db/types";
import { profiles, professionalAccounts as a, professionalApplications as p, reviewDecisions as d } from "@/lib/db/schema";
import { withProfessionalWriteLock, type WriteProbe } from "@/lib/availability/write-lock";
import { acceptanceSettingsChanged, bookingReady, settingsValues, validateBookingSettings, type SettingsValues, type SettingsField } from "@/lib/validation/rules/booking-settings";

export type SettingsEditor = SettingsValues & { editorVersion: number; bookingTermsRevision: number; ready: boolean };
export type SettingsResult = { ok: true; settings: SettingsEditor } | { ok: false; error: "forbidden" | "stale" | "unavailable" | "invalid"; field?: SettingsField };
/** Never pass an error object to the logger: driver errors can contain private SQL and values. */
function logSettingsFailure(error: unknown): void {
  const record = error && typeof error === "object" ? error as Record<string, unknown> : {};
  const cause = record.cause && typeof record.cause === "object" ? record.cause as Record<string, unknown> : {};
  const sqlstate = [record.code, cause.code].find(code => typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) ?? "none";
  const name = typeof record.name === "string" && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(record.name) ? record.name : "UnknownError";
  console.error("[professional.settings]", name, sqlstate);
}
async function owned(tx: AppDb, actorId: string | null, professionalId: string): Promise<SettingsEditor | null> {
  if (!actorId || actorId !== professionalId) return null;
  const [row] = await tx.select({ account: a }).from(a)
    .innerJoin(profiles, and(eq(profiles.id, a.accountId), eq(profiles.role, "professional")))
    .innerJoin(d, and(eq(d.id, a.approvalDecisionId), eq(d.decision, "approve")))
    .innerJoin(p, and(eq(p.id, d.applicationId), eq(p.accountId, a.accountId)))
    .where(eq(a.accountId, professionalId));
  if (!row) return null;
  const value = settingsValues(row.account);
  return { ...value, editorVersion: row.account.editorVersion, bookingTermsRevision: row.account.bookingTermsRevision, ready: bookingReady(value) };
}
export async function readSettings(db: AppDb, actorId: string | null, professionalId: string): Promise<SettingsResult> {
  if (!actorId || actorId !== professionalId) return { ok: false, error: "forbidden" };
  try { return await withProfessionalWriteLock(db, professionalId, async tx => {
    const settings = await owned(tx, actorId, professionalId);
    return settings ? { ok: true, settings } : { ok: false, error: "forbidden" };
  }); } catch (error) { logSettingsFailure(error); return { ok: false, error: "unavailable" }; }
}
export async function saveSettings(db: AppDb, actorId: string | null, professionalId: string, editorVersion: unknown, input: unknown, probe?: WriteProbe): Promise<SettingsResult> {
  if (!actorId || actorId !== professionalId) return { ok: false, error: "forbidden" };
  try { return await withProfessionalWriteLock(db, professionalId, async (tx): Promise<SettingsResult> => {
    const current = await owned(tx, actorId, professionalId);
    if (!current) return { ok: false, error: "forbidden" };
    const valid = validateBookingSettings(input);
    if (!valid.ok) return { ok: false, error: "invalid", field: valid.field };
    if (!Number.isSafeInteger(editorVersion) || (editorVersion as number) < 0 || (editorVersion as number) > current.editorVersion) return { ok: false, error: "stale" };
    const prior = settingsValues(current), value = valid.value;
    // An identical retry is safe even after an uncertain response; it never overwrites changed values.
    if (JSON.stringify(prior) === JSON.stringify(settingsValues(value))) return { ok: true, settings: current };
    if (editorVersion !== current.editorVersion) return { ok: false, error: "stale" };
    await probe?.("afterRead", tx);
    await probe?.("beforeWrite", tx);
    await tx.update(a).set({ ...value, editorVersion: current.editorVersion + 1,
      bookingTermsRevision: current.bookingTermsRevision + (acceptanceSettingsChanged(prior, value) ? 1 : 0),
    }).where(eq(a.accountId, professionalId));
    await probe?.("afterBookingWrite", tx);
    return { ok: true, settings: (await owned(tx, actorId, professionalId))! };
  }, probe); } catch (error) { logSettingsFailure(error); return { ok: false, error: "unavailable" }; }
}
