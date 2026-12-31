import type { Locale } from "@/i18n/routing";
import { cairoDay, shiftDays, weekOf, cairoWallClockToUtc } from "@/lib/time";

/** Public allowlist: authored editor content, never private evidence or destinations. */
export type PublicProfessional = {
  id: string;
  name: string;
  professionalType: "therapist" | "psychiatrist";
  specialties: string[];
  specialtyEntries?: import("@/lib/validation/rules/professional-profile").ProfileSpecialty[];
  career?: Omit<import("@/lib/validation/rules/professional-profile").CareerEntry, "id">[];
  yearsOfExperience: number;
  handle: string | null;
  bio: string | null;
  gender: "male" | "female" | null;
  priceIndividualMinor: number | null;
  priceCoupleMinor: number | null;
  verified: boolean;
};
export type PublicSlot = {
  id: string;
  startsAt: string;
  durationMinutes: number;
  noticeClass: "standard" | "short_notice";
};
export type DiscoveryFilters = { q?: string; role?: string; specialty?: string; gender?: string };

export function filterProfessionals(rows: readonly PublicProfessional[], filters: DiscoveryFilters, locale: Locale, specialtyLabel: (code: string) => string) {
  const query = filters.q?.trim().toLocaleLowerCase(locale) ?? "";
  const collator = new Intl.Collator(locale);
  return rows.filter((row) =>
    (!filters.role || row.professionalType === filters.role) &&
    (!filters.specialty || row.specialties.includes(filters.specialty)) &&
    (!filters.gender || row.gender === filters.gender) &&
    (!query || [row.name, ...row.specialties.flatMap((code) => [code, specialtyLabel(code)]), ...(row.specialtyEntries ?? []).flatMap(s => s.kind === "custom" ? [s.label] : [])]
      .some((text) => text.toLocaleLowerCase(locale).includes(query))),
  ).sort((a, b) => collator.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Four bounded Cairo weeks, matching the frozen picker. Caller input can never widen the read. */
export function discoveryWeek(now: Date, value?: string) {
  const offset = value && /^[0-3]$/.test(value) ? Number(value) : 0;
  const start = shiftDays(weekOf(now)[0], offset * 7);
  return { offset, start, from: cairoWallClockToUtc(start, 0, 0), to: cairoWallClockToUtc(shiftDays(start, 7), 0, 0), today: cairoDay(now) };
}
