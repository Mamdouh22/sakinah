import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readBookableWeek, readDirectory, readProfessional } from "@/lib/discovery/repo";
import { bookingDb, reservationFixture, RESERVATION_NOW, RESERVATION_START } from "../booking/fixtures";
import { createBookingHarness, type BookingHarness } from "../booking/harness";
import { cairoDay } from "@/lib/time";
import { saveProfile } from "@/lib/professional/repo";

describe("Stage 3 public reads offline", () => {
  it("rejects malformed IDs before constructing any query", async () => {
    expect(await readProfessional({} as never, "forged")).toBeNull();
    expect(await readBookableWeek({} as never, "forged", RESERVATION_NOW)).toBeNull();
  });
});

describe.skipIf(process.env.SAKINAH_TEST_RUN_LOCAL_POSITIVE !== "1")("Stage 3 guarded local discovery", () => {
  let h: BookingHarness;
  beforeAll(async () => { h = await createBookingHarness(); });
  afterAll(async () => { if (h) { await h.close(); console.info("Stage 3 discovery runSchemasCleaned=true"); } });
  const db = () => bookingDb(h.sql);
  it("006 US1.2/5/8/23–25/29 publishes custom-only content and omits private evidence", async () => {
    const f = await reservationFixture(h);
    expect(await saveProfile(db(), f.professionalId, f.professionalId, 0, { publicDisplayName: "Custom", yearsOfExperience: 60, handle: "", bio: "", gender: "", career: [], specialties: [{ kind: "custom", label: "CBT-I" }] })).toMatchObject({ ok: true });
    const p = await readProfessional(db(),f.professionalId);
    expect(p).toMatchObject({ name: "Custom", specialties: [], specialtyEntries: [{ kind: "custom", label: "CBT-I" }], bio: null, handle: null, gender: null });
    expect(p).not.toHaveProperty("career");
    expect((await readDirectory(db())).find(p=>p.id===f.professionalId)).toEqual(p);
    expect(JSON.stringify(p)).not.toMatch(/email|mobile|licence|approval|policy|payment/);
  });
  it("reads approval's exact version, badge and allowlist, never account name or private fields", async () => {
    const f = await reservationFixture(h, { verified: true });
    const [{ approval_decision_id: decisionId }] = await h.sql`select approval_decision_id from professional_accounts where account_id=${f.professionalId}`;
    await h.sql`insert into application_versions (application_id, version_no, full_name, years_of_experience, specialty_codes, terms_accepted_at, submitted_at)
      select application_id, 2, 'Unapproved Name', 7, specialty_codes, terms_accepted_at, submitted_at from application_versions where application_id=(select application_id from review_decisions where id=${decisionId}) and version_no=1`;
    await h.sql`update professional_applications set current_version=2 where id=(select application_id from review_decisions where id=${decisionId})`;
    const p = await readProfessional(db(), f.professionalId);
    expect(p).toEqual({ id: f.professionalId, name: "Synthetic User", professionalType: "therapist", specialties: ["individual_therapy"], yearsOfExperience: 1, handle: null, bio: null, gender: null, priceIndividualMinor: 50000, priceCoupleMinor: 90000, verified: true });
    expect((await readDirectory(db())).find((row) => row.id === f.professionalId)).toEqual(p);
    expect(JSON.stringify(await readBookableWeek(db(), f.professionalId, RESERVATION_NOW))).not.toMatch(/PSY-12345|Unapproved Name|example.test|policyEn|licenceCheck|capability|notes|reason/);
    await h.sql`update professional_accounts set licence_revoked_at=${RESERVATION_NOW} where account_id=${f.professionalId}`;
    expect((await readProfessional(db(), f.professionalId))?.verified).toBe(false);
  });
  it.each(["client", "applicant", "rejected", "admin"])("false visibility %s hides directory, profile and direct slots", async (role) => {
    const f = await reservationFixture(h);
    await h.sql`update profiles set role=${role}::account_role where id=${f.professionalId}`;
    expect((await readDirectory(db())).some((p) => p.id === f.professionalId)).toBe(false);
    expect(await readProfessional(db(), f.professionalId)).toBeNull();
    expect(await readBookableWeek(db(), f.professionalId, RESERVATION_NOW)).toBeNull();
    expect(await readBookableWeek(db(), randomUUID(), RESERVATION_NOW)).toBeNull();
  });
  it("keeps absent content absent and refuses incomplete prices or policy", async () => {
    const f = await reservationFixture(h);
    expect((await readProfessional(db(), f.professionalId))?.verified).toBe(false);
    for (const missing of ["price", "policy"]) {
      if (missing === "price") await h.sql`update professional_accounts set price_couple_minor=null, booking_terms_revision=booking_terms_revision+1 where account_id=${f.professionalId}`;
      else await h.sql`update professional_accounts set price_couple_minor=90000, policy_en=null, booking_terms_revision=booking_terms_revision+1 where account_id=${f.professionalId}`;
      expect(await readBookableWeek(db(), f.professionalId, RESERVATION_NOW)).toMatchObject({ settingsReady: false, slots: [] });
    }
  });
  it("removes all non-open states, weekly days off, whole/part closures and stale slots without returning reasons", async () => {
    const f = await reservationFixture(h);
    expect((await readBookableWeek(db(), f.professionalId, RESERVATION_NOW))?.slots.map((s) => s.id)).toEqual([f.slotId]);
    for (const state of ["held", "confirmed", "blocked", "open"]) {
      await h.sql`update availability_slots set state=${state}::slot_state where id=${f.slotId}`;
      expect((await readBookableWeek(db(), f.professionalId, RESERVATION_NOW))?.slots).toHaveLength(state === "open" ? 1 : 0);
    }
    await h.sql`insert into weekly_days_off (professional_id, weekdays) values (${f.professionalId}, ${[cairoDay(RESERVATION_START).weekday]})`;
    expect((await readBookableWeek(db(), f.professionalId, RESERVATION_NOW))?.slots).toEqual([]);
    await h.sql`delete from weekly_days_off where professional_id=${f.professionalId}`;
    for (const whole of [true, false]) {
      const id = randomUUID();
      await h.sql`insert into availability_closures (id, professional_id, cairo_date, whole_day, starts_at, ends_at, reason)
        values (${id}, ${f.professionalId}, ${cairoDay(RESERVATION_START).key}, ${whole}, ${whole ? null : RESERVATION_START}, ${whole ? null : new Date(RESERVATION_START.getTime() + 3600000)}, 'PRIVATE CLOSURE')`;
      expect((await readBookableWeek(db(), f.professionalId, RESERVATION_NOW))?.slots).toEqual([]);
      await h.sql`delete from availability_closures where id=${id}`;
    }
    expect((await readBookableWeek(db(), f.professionalId, new Date(RESERVATION_START.getTime() + 1)))?.slots).toEqual([]);
    await h.sql`update availability_slots set state='held' where id=${f.slotId}`;
    expect((await readBookableWeek(db(), f.professionalId, RESERVATION_NOW))?.slots).toEqual([]);
  });
  it.each([[2, true, 1], [2, false, 0], [14, true, 1], [14, false, 0], [14.001, false, 1], [1.999, true, 0]] as const)("notice boundary %sh opt-in %s", async (hours, accepts, count) => {
    const f = await reservationFixture(h);
    await h.sql`update professional_accounts set accepts_short_notice=${accepts}, booking_terms_revision=booking_terms_revision+1 where account_id=${f.professionalId}`;
    const result = await readBookableWeek(db(), f.professionalId, new Date(RESERVATION_START.getTime() - hours * 3600000));
    expect(result?.slots).toHaveLength(count);
    if (count) expect(result?.slots[0]).toMatchObject({ id: f.slotId, startsAt: RESERVATION_START.toISOString(), durationMinutes: 60, noticeClass: hours > 14 ? "standard" : "short_notice" });
  });
});
