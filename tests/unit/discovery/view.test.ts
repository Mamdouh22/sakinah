import { describe, expect, it } from "vitest";
import { discoveryWeek, filterProfessionals, type PublicProfessional } from "@/lib/discovery/view";

const person = (id: string, name: string, gender: PublicProfessional["gender"] = null): PublicProfessional => ({ id, name, gender, professionalType: "therapist", specialties: ["individual_therapy"], yearsOfExperience: 2, handle: null, bio: null, priceIndividualMinor: null, priceCoupleMinor: null, verified: false });
const rows = [person("b", "Mona", "female"), person("a", "Mona", "male"), person("c", "Ali")];
const label = () => "العلاج الفردي";
describe("Stage 3 discovery view offline", () => {
  it("006 US1.23–25/40/41 searches custom-only labels without making them selectable listed filters", () => {
    const custom: PublicProfessional = { ...person("custom", "Zara"), specialties: [], specialtyEntries: [{ kind: "custom", label: "CBT-I" }] };
    expect(filterProfessionals([custom, ...rows], { q: " cbt-i " }, "en", label)).toEqual([custom]);
    expect(filterProfessionals([custom], { specialty: "CBT-I" }, "en", label)).toEqual([]);
    expect(filterProfessionals([custom], { q: "cbt-i", specialty: "individual_therapy" }, "en", label)).toEqual([]);
    expect(filterProfessionals([custom, ...rows], {}, "en", label).at(-1)).toEqual(custom);
  });
  it("combines search with every filter and excludes unstated gender only when filtered", () => {
    expect(filterProfessionals(rows, {}, "en", label)).toHaveLength(3);
    expect(filterProfessionals(rows, { q: "mona", role: "therapist", specialty: "individual_therapy", gender: "female" }, "en", label).map((p) => p.id)).toEqual(["b"]);
    expect(filterProfessionals(rows, { q: "Mona", gender: "male", role: "psychiatrist" }, "en", label)).toEqual([]);
    expect(filterProfessionals(rows, { gender: "male", specialty: "trauma_ptsd" }, "en", label)).toEqual([]);
    expect(filterProfessionals(rows, { gender: "female" }, "en", label).map((p) => p.id)).toEqual(["b"]);
  });
  it("searches authored names, specialty codes and translated labels", () => {
    for (const q of [" فردي ", "individual_therapy", "العلاج"]) expect(filterProfessionals(rows, { q }, "ar", label)).toHaveLength(3);
    expect(filterProfessionals(rows, { q: "nobody" }, "en", label)).toEqual([]);
  });
  it.each(["ar", "en"] as const)("uses the %s collator and stable ID tiebreaker without mutating input", (locale) => {
    const sample = [...rows, person("z", "آدم"), person("y", "Émile")];
    const expected = [...sample].sort((a, b) => new Intl.Collator(locale).compare(a.name, b.name) || a.id.localeCompare(b.id));
    expect(filterProfessionals(sample, {}, locale, label)).toEqual(expected);
    expect(rows.map((p) => p.id)).toEqual(["b", "a", "c"]);
  });
  it("bounds query weeks and resolves Cairo dates through the zone at DST", () => {
    const now = new Date("2027-04-29T22:30:00Z");
    expect(discoveryWeek(now).today.key).toBe("2027-04-30");
    for (const invalid of ["-1", "4", "9999", "1.5", "2027-01-01"]) expect(discoveryWeek(now, invalid).offset).toBe(0);
    const week = discoveryWeek(now, "1");
    expect(week.start.key).toBe("2027-05-02");
    expect(week.from.toISOString()).toBe("2027-05-01T21:00:00.000Z");
  });
});
