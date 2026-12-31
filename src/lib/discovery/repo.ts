import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import type { AppDb } from "@/lib/db/types";
import { profiles, professionalAccounts as accounts, professionalApplications as applications, applicationVersions as versions, reviewDecisions as decisions, professionalSpecialties, professionalCareerEntries } from "@/lib/db/schema";
import { canShowAvailabilityToClients } from "@/lib/availability/visibility";
import { readVisibleOpenSlots } from "@/lib/availability/repo";
import { evaluateEligibility } from "@/lib/booking/eligibility";
import { bookingSettings } from "@/lib/validation";
import { policyForLocale } from "@/lib/booking/terms";
import { hasVerificationBadge } from "@/lib/onboarding/badge";
import { discoveryWeek, type PublicProfessional, type PublicSlot } from "./view";

// Never select contacts, licence text, documents, notes, or closure reasons.
function approvedRows(db: AppDb, id?: string) {
  return db.select({
    id: accounts.accountId, accountRole: profiles.role,
    name: sql<string>`coalesce(${accounts.publicDisplayName}, ${versions.fullName})`, professionalType: applications.professionalType,
    specialties: versions.specialtyCodes, yearsOfExperience: sql<number>`coalesce(${accounts.yearsOfExperience}, ${versions.yearsOfExperience})`,
    handle: accounts.handle, bio: accounts.bio, gender: accounts.gender,
    priceIndividualMinor: accounts.priceIndividualMinor, priceCoupleMinor: accounts.priceCoupleMinor,
    hasLicence: sql<boolean>`nullif(trim(${versions.licenceNumber}), '') is not null`,
    licenceCheck: decisions.licenceCheck, suspendedAt: accounts.suspendedAt, licenceRevokedAt: accounts.licenceRevokedAt,
    holdHours: accounts.holdHours, policyAr: accounts.policyAr, policyEn: accounts.policyEn,
    acceptsShortNotice: accounts.acceptsShortNotice,
  }).from(accounts)
    .innerJoin(profiles, eq(profiles.id, accounts.accountId))
    .innerJoin(decisions, and(eq(decisions.id, accounts.approvalDecisionId), eq(decisions.decision, "approve")))
    .innerJoin(applications, and(eq(applications.id, decisions.applicationId), eq(applications.accountId, accounts.accountId)))
    .innerJoin(versions, and(eq(versions.applicationId, decisions.applicationId), eq(versions.versionNo, decisions.versionNo)))
    .where(id ? eq(accounts.accountId, id) : undefined);
}
type ApprovedRow = Awaited<ReturnType<typeof approvedRows>>[number];
function publicView(row: ApprovedRow): PublicProfessional {
  return {
    id: row.id, name: row.name, professionalType: row.professionalType,
    specialties: row.specialties, yearsOfExperience: row.yearsOfExperience,
    handle: row.handle, bio: row.bio?.trim() ? row.bio : null,
    gender: row.gender === "male" || row.gender === "female" ? row.gender : null,
    priceIndividualMinor: row.priceIndividualMinor, priceCoupleMinor: row.priceCoupleMinor,
    verified: hasVerificationBadge({ licenceNumber: row.hasLicence ? "present" : null, licenceCheck: row.licenceCheck, suspendedAt: row.suspendedAt, licenceRevokedAt: row.licenceRevokedAt }),
  };
}
async function editedPublicView(db: AppDb, row: ApprovedRow): Promise<PublicProfessional> {
  const result = publicView(row);
  const entries = await db.select({ kind: professionalSpecialties.kind, code: professionalSpecialties.listedCode, label: professionalSpecialties.customLabel }).from(professionalSpecialties).where(eq(professionalSpecialties.professionalId, row.id)).orderBy(asc(professionalSpecialties.position));
  if (entries.length) {
    result.specialties = entries.filter(e => e.kind === "listed").map(e => e.code!);
    result.specialtyEntries = entries.map(e => e.kind === "listed" ? { kind: "listed", code: e.code! } : { kind: "custom", label: e.label! });
  }
  const career = await db.select({ kind: professionalCareerEntries.kind, title: professionalCareerEntries.title, institution: professionalCareerEntries.institution, description: professionalCareerEntries.description, startYear: professionalCareerEntries.startYear, endYear: professionalCareerEntries.endYear }).from(professionalCareerEntries).where(eq(professionalCareerEntries.professionalId,row.id)).orderBy(asc(professionalCareerEntries.position));
  if (career.length) result.career = career as NonNullable<PublicProfessional["career"]>;
  return result;
}
const visible = (row: ApprovedRow) => canShowAvailabilityToClients({ role: row.accountRole });
const validId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

export async function readDirectory(db: AppDb): Promise<PublicProfessional[]> {
  return Promise.all((await approvedRows(db)).filter(visible).map(row => editedPublicView(db, row)));
}
export async function readProfessional(db: AppDb, id: string): Promise<PublicProfessional | null> {
  if (!validId(id)) return null;
  const [row] = await approvedRows(db, id);
  return row && visible(row) ? editedPublicView(db, row) : null;
}
export async function readBookableWeek(db: AppDb, id: string, now: Date, week?: string) {
  if (!validId(id)) return null;
  const [row] = await approvedRows(db, id);
  if (!row || !visible(row)) return null;
  const range = discoveryWeek(now, week);
  const ready = bookingSettings(row).ok && policyForLocale(row, "ar") !== null;
  const slots: PublicSlot[] = [];
  if (ready) {
    // This bounded reader already removes closures/weekly days off and all non-open states.
    const open = await readVisibleOpenSlots(db, id, range.from, range.to);
    for (const slot of open) {
      const result = evaluateEligibility({ professional: { id, role: row.accountRole, acceptsShortNotice: row.acceptsShortNotice }, slot, now,
        weekdaysOff: [], closures: [], otherSlots: [] });
      if (result.ok) slots.push({ id: slot.id, startsAt: slot.startsAt.toISOString(), durationMinutes: slot.durationMinutes, noticeClass: result.noticeClass });
    }
  }
  return { professional: await editedPublicView(db, row), slots, settingsReady: ready, week: range.offset, now: now.toISOString() };
}
