/**
 * The fixed, Sakinah-owned specialties list (spec FR-002a, brief.md section 6). PROVISIONAL: the content owner may
 * change entries and order before launch. Applicants choose from this list and cannot type their own.
 * Each code has a name in both languages under the `specialties` namespace of the translation files.
 */
export const SPECIALTY_CODES = [
  "individual_therapy",
  "couples_therapy",
  "family_therapy",
  "child_adolescent_therapy",
  "addiction_treatment",
  "trauma_ptsd",
  "anxiety_depression",
  "career_life_coaching",
] as const;

export type SpecialtyCode = (typeof SPECIALTY_CODES)[number];

export function isSpecialtyCode(value: string): value is SpecialtyCode {
  return (SPECIALTY_CODES as readonly string[]).includes(value);
}
