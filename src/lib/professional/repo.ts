import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import type { AppDb } from "@/lib/db/types";
import { profiles, professionalAccounts as a, reviewDecisions as d, applicationVersions as v, professionalApplications as p, professionalSpecialties as s, professionalCareerEntries as c } from "@/lib/db/schema";
import { withProfessionalWriteLock, type WriteProbe } from "@/lib/availability/write-lock";
import { validateProfessionalProfile, type ProfileValues, type ProfileError } from "@/lib/validation/rules/professional-profile";
import { claimHandle, HandleConflict } from "./handles";

export type ProfileEditor = ProfileValues & { editorVersion: number };
export type ProfileResult = { ok: true; profile: ProfileEditor } | { ok: false; error: "forbidden" | "stale" | "handleTaken" | "unavailable" | "invalid"; field?: ProfileError };
async function owned(tx: AppDb, actorId: string | null, professionalId: string): Promise<ProfileEditor | null> {
  if (!actorId || actorId !== professionalId) return null;
  const [row] = await tx.select({ publicDisplayName: a.publicDisplayName, approvedName: v.fullName, yearsOfExperience: a.yearsOfExperience, approvedYears: v.yearsOfExperience,
    approvedSpecialties: v.specialtyCodes, handle: a.handle, bio: a.bio, gender: a.gender, editorVersion: a.editorVersion,
  }).from(a).innerJoin(profiles, and(eq(profiles.id, a.accountId), eq(profiles.role, "professional")))
    .innerJoin(d, and(eq(d.id, a.approvalDecisionId), eq(d.decision, "approve")))
    .innerJoin(p, and(eq(p.id, d.applicationId), eq(p.accountId, a.accountId)))
    .innerJoin(v, and(eq(v.applicationId, d.applicationId), eq(v.versionNo, d.versionNo)))
    .where(eq(a.accountId, professionalId));
  if (!row) return null;
  const specialties = await tx.select().from(s).where(eq(s.professionalId, professionalId)).orderBy(asc(s.position));
  const career = await tx.select().from(c).where(eq(c.professionalId, professionalId)).orderBy(asc(c.position));
  return { publicDisplayName: row.publicDisplayName ?? row.approvedName, yearsOfExperience: row.yearsOfExperience ?? row.approvedYears,
    handle: row.handle, bio: row.bio, gender: row.gender === "male" || row.gender === "female" ? row.gender : null, editorVersion: row.editorVersion,
    specialties: specialties.length ? specialties.map((e) => e.kind === "listed" ? { id: e.id, kind: "listed" as const, code: e.listedCode! } : { id: e.id, kind: "custom" as const, label: e.customLabel! }) : row.approvedSpecialties.map((code) => ({ kind: "listed" as const, code })),
    career: career.map(({ id, kind, title, institution, description, startYear, endYear }) => ({ id, kind: kind as "education" | "work", title, institution, description, startYear, endYear })),
  };
}
export async function readProfile(db: AppDb, actorId: string | null, professionalId: string): Promise<ProfileResult> {
  if (!actorId || actorId !== professionalId) return { ok: false, error: "forbidden" };
  try { return await withProfessionalWriteLock(db, professionalId, async (tx) => {
    const profile = await owned(tx, actorId, professionalId);
    return profile ? { ok: true, profile } : { ok: false, error: "forbidden" };
  }); } catch { return { ok: false, error: "unavailable" }; }
}
export async function saveProfile(db: AppDb, actorId: string | null, professionalId: string, editorVersion: unknown, input: unknown, probe?: WriteProbe): Promise<ProfileResult> {
  if (!actorId || actorId !== professionalId) return { ok: false, error: "forbidden" };
  try { return await withProfessionalWriteLock(db, professionalId, async (tx): Promise<ProfileResult> => {
    const current = await owned(tx, actorId, professionalId);
    if (!current) return { ok: false, error: "forbidden" };
    const valid = validateProfessionalProfile(input);
    if (!valid.ok) return { ok: false, error: "invalid", field: valid.field };
    if (!Number.isSafeInteger(editorVersion) || editorVersion !== current.editorVersion) return { ok: false, error: "stale" };
    const value = valid.value;
    const { editorVersion: oldVersion, ...old } = current;
    if (JSON.stringify(value) === JSON.stringify(old)) return { ok: true, profile: current };
    // Stable IDs are scoped to this professional. Never accept another owner's entry ID.
    if (value.career.some((e) => e.id && !current.career.some((old) => old.id === e.id))) return { ok: false, error: "invalid", field: "career" };
    if (value.specialties.some((e) => e.id && !current.specialties.some((old) => old.id === e.id))) return { ok: false, error: "invalid", field: "specialties" };
    await claimHandle(tx, professionalId, value.handle);
    await probe?.("beforeWrite", tx);
    await tx.update(a).set({ publicDisplayName: value.publicDisplayName, yearsOfExperience: value.yearsOfExperience, handle: value.handle, bio: value.bio, gender: value.gender, editorVersion: oldVersion + 1 }).where(eq(a.accountId, professionalId));
    const priorSpecialties = await tx.select().from(s).where(eq(s.professionalId, professionalId));
    await tx.delete(s).where(eq(s.professionalId, professionalId));
    await tx.insert(s).values(value.specialties.map((e, position) => ({ id: e.id ?? priorSpecialties.find(old => e.kind === old.kind && (e.kind === "listed" ? old.listedCode === e.code : old.customLabel === e.label))?.id ?? randomUUID(), professionalId, position, kind: e.kind, listedCode: e.kind === "listed" ? e.code : null, customLabel: e.kind === "custom" ? e.label : null })));
    await tx.delete(c).where(eq(c.professionalId, professionalId));
    if (value.career.length) await tx.insert(c).values(value.career.map((e, position) => ({ ...e, id: e.id ?? randomUUID(), professionalId, position })));
    return { ok: true, profile: (await owned(tx, actorId, professionalId))! };
  }, probe); } catch (error) { return { ok: false, error: error instanceof HandleConflict ? "handleTaken" : "unavailable" }; }
}
