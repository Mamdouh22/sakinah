import { isSpecialtyCode } from "@/lib/onboarding/specialties";
import ar from "../../../../messages/ar.json";
import en from "../../../../messages/en.json";

export type ProfileSpecialty = ({ kind: "listed"; code: string } | { kind: "custom"; label: string }) & { id?: string };
export type CareerEntry = { id?: string; kind: "education" | "work"; title: string; institution: string; description: string | null; startYear: number | null; endYear: number | null };
export type ProfileValues = { publicDisplayName: string; yearsOfExperience: number; handle: string | null; bio: string | null; gender: "male" | "female" | null; specialties: ProfileSpecialty[]; career: CareerEntry[] };
export type ProfileError = "name" | "experience" | "handle" | "bio" | "gender" | "specialties" | "career" | "protected";
export type ProfileValidation = { ok: true; value: ProfileValues } | { ok: false; field: ProfileError };
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown) => typeof v === "string" ? v.trim() : "";
const size = (v: string) => [...v].length;
const whole = (v: unknown) => (typeof v === "number" || typeof v === "string") && /^\d+$/.test(String(v)) && Number.isSafeInteger(Number(v));
const allowedKeys = (v: Record<string, unknown>, keys: string[]) => Object.keys(v).every((k) => keys.includes(k));
export function cairoYear(now: Date): number { return Number(new Intl.DateTimeFormat("en", { timeZone: "Africa/Cairo", year: "numeric" }).format(now)); }

/** Slice 006 only. Account/application validators deliberately retain their original rules. */
export function validateProfessionalProfile(input: unknown, now = new Date()): ProfileValidation {
  const fail = (field: ProfileError): ProfileValidation => ({ ok: false, field });
  if (!object(input) || !allowedKeys(input, ["publicDisplayName", "yearsOfExperience", "handle", "bio", "gender", "specialties", "career"])) return fail("protected");
  const publicDisplayName = text(input.publicDisplayName);
  if (size(publicDisplayName) < 3 || size(publicDisplayName) > 100 || ![...publicDisplayName].every((c) => c === " " || (/^[\p{L}\p{M}]$/u.test(c) && /^[\p{Script=Arabic}\p{Script=Latin}\p{M}]$/u.test(c)))) return fail("name");
  if (!whole(input.yearsOfExperience) || Number(input.yearsOfExperience) > 60) return fail("experience");
  if (![input.handle, input.bio, input.gender].every((v) => v == null || typeof v === "string")) return fail("protected");
  const handle = text(input.handle).toLowerCase() || null;
  if (handle && !/^[a-z0-9._-]{3,30}$/.test(handle)) return fail("handle");
  const bio = text(input.bio) || null;
  if (bio && (size(bio) < 20 || size(bio) > 600)) return fail("bio");
  const gender = text(input.gender) || null;
  if (gender !== null && gender !== "male" && gender !== "female") return fail("gender");
  if (!Array.isArray(input.specialties) || !input.specialties.length) return fail("specialties");
  const specialties: ProfileSpecialty[] = [], specialtyIds = new Set<string>();
  for (const entry of input.specialties) {
    if (!object(entry)) return fail("specialties");
    if (entry.id !== undefined && (typeof entry.id !== "string" || !/^[0-9a-f-]{36}$/i.test(entry.id) || specialtyIds.has(entry.id))) return fail("specialties");
    if (typeof entry.id === "string") specialtyIds.add(entry.id);
    const identity = entry.id ? { id: entry.id as string } : {};
    if (entry.kind === "listed" && allowedKeys(entry, ["id", "kind", "code"]) && typeof entry.code === "string" && isSpecialtyCode(entry.code)) specialties.push({ ...identity, kind: "listed", code: entry.code });
    else if (entry.kind === "custom" && allowedKeys(entry, ["id", "kind", "label"])) {
      const label = text(entry.label);
      if (size(label) < 1 || size(label) > 100 || ![...label].every((c) => /^[\p{L}\p{M}\p{N}\p{P} ]$/u.test(c) && (!/\p{L}/u.test(c) || /[\p{Script=Arabic}\p{Script=Latin}]/u.test(c)))) return fail("specialties");
      specialties.push({ ...identity, kind: "custom", label });
    } else return fail("specialties");
  }
  // Compare authored custom labels only to explicitly selected listed labels in either language.
  const key = (v: string) => v.trim().toLowerCase();
  const selectedLabels = new Set(specialties.flatMap((s) => s.kind === "listed" ? [ar.specialties[s.code as keyof typeof ar.specialties], en.specialties[s.code as keyof typeof en.specialties]].map(key) : []));
  const seen = new Set<string>();
  const unique = specialties.filter((s) => {
    if (s.kind === "custom" && selectedLabels.has(key(s.label))) return false;
    const id = s.kind === "listed" ? `listed:${s.code}` : `custom:${key(s.label)}`;
    if (seen.has(id)) return false;
    seen.add(id); return true;
  });
  if (!Array.isArray(input.career)) return fail("career");
  const career: CareerEntry[] = [], ids = new Set<string>();
  for (const entry of input.career) {
    if (!object(entry) || !allowedKeys(entry, ["id", "kind", "title", "institution", "description", "startYear", "endYear"]) || (entry.kind !== "education" && entry.kind !== "work")) return fail("career");
    if (entry.id !== undefined && (typeof entry.id !== "string" || !/^[0-9a-f-]{36}$/i.test(entry.id) || ids.has(entry.id))) return fail("career");
    if (typeof entry.id === "string") ids.add(entry.id);
    const title = text(entry.title), institution = text(entry.institution), description = text(entry.description) || null;
    if (!title || size(title) > 150 || !institution || size(institution) > 150 || (description && size(description) > 1000) || (entry.description != null && typeof entry.description !== "string")) return fail("career");
    const years: (number | null)[] = [];
    for (const v of [entry.startYear, entry.endYear]) {
      if (v === "" || v == null) years.push(null);
      else if (whole(v) && Number(v) >= 1900 && Number(v) <= cairoYear(now)) years.push(Number(v));
      else return fail("career");
    }
    const [startYear, endYear] = years;
    if (startYear !== null && endYear !== null && endYear < startYear) return fail("career");
    career.push({ ...(entry.id ? { id: entry.id as string } : {}), kind: entry.kind, title, institution, description, startYear, endYear });
  }
  return { ok: true, value: { publicDisplayName, yearsOfExperience: Number(input.yearsOfExperience), handle, bio, gender, specialties: unique, career } };
}
