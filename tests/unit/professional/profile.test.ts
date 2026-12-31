import { describe, expect, it } from "vitest";
import { beforeAll, afterAll } from "vitest";
import { readProfile, saveProfile } from "@/lib/professional/repo";
import { readProfessional } from "@/lib/discovery/repo";
import { createBookingHarness, type BookingHarness } from "../booking/harness";
import { bookingDb, reservationFixture, syntheticEditorActor, RESERVATION_NOW } from "../booking/fixtures";
import { reserve, persistLifecycle } from "@/lib/booking/repo";
import { confirmedBookingEntitlement } from "@/lib/booking/access";
import { bookings } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { profileInput } from "./persisted-fixtures";
import { validateProfessionalProfile } from "@/lib/validation/rules/professional-profile";
import { rules } from "@/lib/validation";
const { name, specialties } = rules;

export const validProfile = () => ({ publicDisplayName: "Nour", yearsOfExperience: "0", handle: "", bio: "", gender: "", specialties: [{ kind: "custom", label: "CBT-I" }], career: [] });
const check = (changes: object) => validateProfessionalProfile({ ...validProfile(), ...changes }, new Date("2026-12-31T22:30:00Z"));
describe("006 US1 shared profile boundaries", () => {
  it("US1.1/2/8/12/14/15/18: independent single-word name and absent optional content; onboarding unchanged", () => {
    expect(check({}).ok).toBe(true);
    expect(name("Nour").ok).toBe(false);
    expect(specialties("custom").ok).toBe(false);
    for (const n of [3, 100]) expect(check({ publicDisplayName: "A".repeat(n) }).ok).toBe(true);
  });
  it.each(["Ab", "A".repeat(101), "Nour1", "Nour!"])("US1.16/17 refuses public name %s", (publicDisplayName) => expect(check({ publicDisplayName }).ok).toBe(false));
  it.each(["", " ", "1.5", "-1", "61"])("US1.7/44 refuses experience %s", (yearsOfExperience) => expect(check({ yearsOfExperience }).ok).toBe(false));
  it("US1.44 accepts inclusive whole experience", () => { for (const yearsOfExperience of [0, 60]) expect(check({ yearsOfExperience }).ok).toBe(true); });
  it("US1.3/43 trims, clears and bounds authored plain-text biography", () => {
    for (const n of [20, 600]) expect(check({ bio: ` ${"a".repeat(n)} ` }).ok).toBe(true);
    for (const n of [1, 19, 601]) expect(check({ bio: "a".repeat(n) }).ok).toBe(false);
    expect(check({ bio: "  " })).toMatchObject({ ok: true, value: { bio: null } });
  });
  it("US1.9–11/19–22/40/41: unlimited ordered labels, exact duplicate collapse and explicit listed precedence", () => {
    expect(check({ specialties: [] }).ok).toBe(false);
    for (const label of ["", " ", "a".repeat(101)]) expect(check({ specialties: [{ kind: "custom", label }] }).ok).toBe(false);
    for (const label of ["x", "a".repeat(100), "CBT 2", "Therapy (CBT)", "علاج"] ) expect(check({ specialties: [{ kind: "custom", label }] }).ok).toBe(true);
    expect(check({ specialties: Array.from({ length: 9 }, (_, n) => ({ kind: "custom", label: `CBT ${n}` })) })).toMatchObject({ ok: true, value: { specialties: expect.any(Array) } });
    expect(check({ specialties: [{ kind: "custom", label: " CBT-I " }, { kind: "custom", label: "cbt-i" }] })).toMatchObject({ ok: true, value: { specialties: [{ kind: "custom", label: "CBT-I" }] } });
    expect(check({ specialties: [{ kind: "custom", label: "Individual therapy" }, { kind: "listed", code: "individual_therapy" }] })).toMatchObject({ ok: true, value: { specialties: [{ kind: "listed", code: "individual_therapy" }] } });
  });
  it("US1.30–39: trims career, retains order/plain text, Cairo rollover and optional years", () => {
    const entry = { kind: "education", title: " <b>Degree</b> ", institution: " Place ", description: " ", startYear: "1900", endYear: "2027" };
    expect(check({ career: [entry] })).toMatchObject({ ok: true, value: { career: [{ title: "<b>Degree</b>", institution: "Place", description: null, startYear: 1900, endYear: 2027 }] } });
    for (const patch of [{ startYear: 1899 }, { endYear: 2028 }, { startYear: 2000.5 }, { startYear: 2027, endYear: 2026 }, { title: " " }, { institution: "a".repeat(151) }, { description: "a".repeat(1001) }]) expect(check({ career: [{ ...entry, ...patch }] }).ok).toBe(false);
    expect(check({ career: [{ ...entry, title: "a".repeat(150), institution: "a".repeat(150), description: "a".repeat(1000), startYear: "", endYear: "" }] }).ok).toBe(true);
  });
  it("US1.4/6/13/31/35 refuses protected evidence fields", () => {
    for (const field of ["role", "approvalDecisionId", "licenceNumber", "verified", "accountId"]) expect(check({ [field]: "forged" }).ok).toBe(false);
  });
});

describe.skipIf(process.env.SAKINAH_TEST_RUN_LOCAL_POSITIVE !== "1")("006 guarded persisted profile", () => {
  let h: BookingHarness;
  beforeAll(async () => { h = await createBookingHarness(); });
  afterAll(async () => { if (h) await h.close(); });
  const db = () => bookingDb(h.sql);
  it("US1.9/10/40/41 persists more than five mixed specialties, with explicit listed precedence and stable entry identities", async () => {
    const f = await reservationFixture(h);
    const specialties = [
      { kind: "custom", label: "Individual therapy" }, { kind: "listed", code: "individual_therapy" },
      { kind: "custom", label: " CBT-I " }, { kind: "custom", label: "cbt-i" },
      ...Array.from({ length: 7 }, (_,i) => ({ kind: "custom", label: `Distinct ${i}` })),
    ];
    const saved = await saveProfile(db(), f.professionalId, f.professionalId, 0, { ...validProfile(), specialties });
    if (!saved.ok) throw new Error("Expected valid mixed profile");
    expect(saved.profile.specialties).toHaveLength(9);
    expect(saved.profile.specialties.slice(0,2)).toMatchObject([{ kind: "listed", code: "individual_therapy" }, { kind: "custom", label: "CBT-I" }]);
    const ids = await h.sql`select id from professional_specialties where professional_id=${f.professionalId} order by position`;
    expect(await saveProfile(db(), f.professionalId, f.professionalId, 1, { ...profileInput(saved.profile), publicDisplayName: "Changed", specialties: saved.profile.specialties.map((e,i) => i === 1 ? { ...e, kind: "custom", label: "Updated CBT-I" } : e) })).toMatchObject({ ok: true });
    expect(await h.sql`select id from professional_specialties where professional_id=${f.professionalId} order by position`).toEqual(ids);
  });
  it("US1.6/29: profile edits retain approval/badge/licence and all confirmed booking evidence and link access", async () => {
    const f = await reservationFixture(h, { verified: true });
    const saved = await reserve(f.deps, f.input);
    if (!saved.ok) throw new Error("Synthetic reservation failed");
    const base = { bookingId: saved.booking.id, authorise: () => true, now: () => RESERVATION_NOW };
    expect(await persistLifecycle(db(), { ...base, actor: "client", expectedVersion: 1, event: { type: "receiptUpload", now: RESERVATION_NOW } })).toMatchObject({ ok: true });
    expect(await persistLifecycle(db(), { ...base, actor: "professional", expectedVersion: 2, event: { type: "confirmReceipt", now: RESERVATION_NOW, sessionLink: "https://meet.example.test/confirmed" } })).toMatchObject({ ok: true });
    const before = await h.sql`select * from bookings where id=${saved.booking.id}`;
    const approval = await h.sql`select approval_decision_id,approved_at,booking_terms_revision from professional_accounts where account_id=${f.professionalId}`;
    expect(await saveProfile(db(), f.professionalId, f.professionalId, 0, { ...validProfile(), handle: "confirmed-owner" })).toMatchObject({ ok: true });
    expect(await h.sql`select * from bookings where id=${saved.booking.id}`).toEqual(before);
    expect(await h.sql`select approval_decision_id,approved_at,booking_terms_revision from professional_accounts where account_id=${f.professionalId}`).toEqual(approval);
    const [booking] = await db().select().from(bookings).where(eq(bookings.id, saved.booking.id));
    expect(confirmedBookingEntitlement(booking, { capabilityHash: (f.deps.authority as { capabilityHash: string }).capabilityHash, initiatingClientAccountId: null }, f.deps.authority)).toMatchObject({ status: "confirmed", sessionLink: "https://meet.example.test/confirmed" });
    expect(await readProfessional(db(), f.professionalId)).toMatchObject({ verified: true });
  });
  it("US1.1/5/8–15/19/23–25/30–35/39: atomic save/reopen, custom-only, chosen order and exact provenance", async () => {
    const f = await reservationFixture(h, { verified: true });
    const before = await h.sql`select row_to_json(v) as evidence from application_versions v where application_id=${f.applicationId}`;
    const account = await h.sql`select row_to_json(p) as evidence from profiles p where id=${f.professionalId}`;
    const saved = await saveProfile(db(), f.professionalId, f.professionalId, 0, { ...validProfile(), handle: "profile-nour", career: [{ kind: "work", title: "<b>Work</b>", institution: "Practice", startYear: null, endYear: null }, { kind: "education", title: "Degree", institution: "School", startYear: 1900, endYear: 1900 }] });
    expect(saved).toMatchObject({ ok: true, profile: { publicDisplayName: "Nour", editorVersion: 1 } });
    expect(await readProfile(db(), f.professionalId, f.professionalId)).toEqual(saved);
    const publicResult = await readProfessional(db(), f.professionalId);
    expect(publicResult).toMatchObject({ name: "Nour", specialties: [], specialtyEntries: [{ kind: "custom", label: "CBT-I" }], verified: true, yearsOfExperience: 0, career: [{ kind: "work", title: "<b>Work</b>" }, { kind: "education", title: "Degree" }] });
    expect(JSON.stringify(publicResult)).not.toMatch(/PSY-|example.test|policy|approval|licence|mobile/);
    expect(await h.sql`select row_to_json(v) as evidence from application_versions v where application_id=${f.applicationId}`).toEqual(before);
    expect(await h.sql`select row_to_json(p) as evidence from profiles p where id=${f.professionalId}`).toEqual(account);
    if (!saved.ok) throw new Error("Save failed");
    expect(await saveProfile(db(), f.professionalId, f.professionalId, 1, profileInput(saved.profile))).toEqual(saved);
    const reversed = { ...profileInput(saved.profile), career: [...saved.profile.career].reverse() };
    expect(await saveProfile(db(), f.professionalId, f.professionalId, 1, reversed)).toMatchObject({ ok: true, profile: { editorVersion: 2, career: [{ kind: "education" }, { kind: "work" }] } });
    expect(await saveProfile(db(), f.professionalId, f.professionalId, 1, profileInput(saved.profile))).toEqual({ ok: false, error: "stale" });
  });
  it("US1.4/6/7/13/31/35: wrong actors, revoked role, forged fields, invalid values and failed writes leave evidence unchanged", async () => {
    const f = await reservationFixture(h);
    for (const role of ["client", "applicant", "rejected", "admin"] as const) {
      const actor = await syntheticEditorActor(h, role);
      expect(await readProfile(db(), actor.id, f.professionalId)).toEqual({ ok: false, error: "forbidden" });
      expect(await saveProfile(db(), actor.id, f.professionalId, 0, validProfile())).toEqual({ ok: false, error: "forbidden" });
      expect(await saveProfile(db(), actor.id, actor.id, 0, validProfile())).toEqual({ ok: false, error: "forbidden" });
    }
    const other = await reservationFixture(h);
    for (const id of [null, other.professionalId]) {
      expect(await readProfile(db(), id, f.professionalId)).toEqual({ ok: false, error: "forbidden" });
      expect(await saveProfile(db(), id, f.professionalId, 0, validProfile())).toEqual({ ok: false, error: "forbidden" });
    }
    const original = await readProfile(db(), f.professionalId, f.professionalId);
    for (const input of [{ ...validProfile(), role: "professional" }, { ...validProfile(), yearsOfExperience: "" }]) expect(await saveProfile(db(), f.professionalId, f.professionalId, 0, input)).toMatchObject({ ok: false, error: "invalid" });
    expect(await saveProfile(db(), f.professionalId, f.professionalId, 0, { ...validProfile(), handle: "rolled-back" }, async(stage) => { if (stage === "beforeWrite") throw new Error("synthetic storage failure"); })).toEqual({ ok: false, error: "unavailable" });
    expect(await readProfile(db(), f.professionalId, f.professionalId)).toEqual(original);
    expect(await h.sql`select * from professional_handles where canonical_handle='rolled-back'`).toHaveLength(0);
    // Fail after account/specialty writes to prove the whole transaction, including a new handle, rolls back.
    await h.sql`alter table professional_career_entries add constraint synthetic_failure check (title <> 'FAIL')`;
    try {
      expect(await saveProfile(db(), f.professionalId, f.professionalId, 0, { ...validProfile(), handle: "also-rolled-back", career: [{ kind: "work", title: "FAIL", institution: "Synthetic", startYear: null, endYear: null }] })).toEqual({ ok: false, error: "unavailable" });
      expect(await readProfile(db(), f.professionalId, f.professionalId)).toEqual(original);
      expect(await h.sql`select * from professional_handles where canonical_handle='also-rolled-back'`).toHaveLength(0);
    } finally { await h.sql`alter table professional_career_entries drop constraint synthetic_failure`; }
    await h.sql`update profiles set role='rejected' where id=${f.professionalId}`;
    expect(await readProfile(db(), f.professionalId, f.professionalId)).toEqual({ ok: false, error: "forbidden" });
  });
});
