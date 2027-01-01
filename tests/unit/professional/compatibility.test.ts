import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { createBookingHarness, type BookingHarness } from "../booking/harness";
import { reservationFixture } from "../booking/fixtures";
import { rules } from "@/lib/validation";
const { name, specialties, years } = rules;
it("US1.18 onboarding retains two-word names, 1–5 listed specialties and experience rules", () => {
  expect(name("Nour").ok).toBe(false);
  expect(name("Nour Ali").ok).toBe(true);
  expect(specialties("CBT-I").ok).toBe(false);
  expect(specialties("individual_therapy,couples_therapy,family_therapy,child_adolescent_therapy,addiction_treatment,trauma_ptsd").ok).toBe(false);
  expect(years("0").ok).toBe(true);
});

describe.skipIf(process.env.SAKINAH_TEST_RUN_LOCAL_POSITIVE !== "1")("006 synthetic pre-editor migration", () => {
  it("T007 maps genuine approved values only, reserves current canonical handles without invented history", async () => {
    let id = "", applicationId = "";
    const h = await createBookingHarness(process.env, async sql => {
      const f = await reservationFixture({ sql } as BookingHarness, { verified: true, beforePaymentMigration: true });
      id = f.professionalId; applicationId = f.applicationId;
      await sql`update professional_accounts set handle='original.handle' where account_id=${id}`;
    });
    try {
      expect(await h.sql`select public_display_name,years_of_experience,editor_version,handle from professional_accounts where account_id=${id}`).toMatchObject([{ public_display_name: "Synthetic User", years_of_experience: 1, editor_version: 0, handle: "original.handle" }]);
      expect(await h.sql`select listed_code,position from professional_specialties where professional_id=${id}`).toMatchObject([{ listed_code: "individual_therapy", position: 0 }]);
      expect(await h.sql`select canonical_handle,professional_id from professional_handles`).toMatchObject([{ canonical_handle: "original.handle", professional_id: id }]);
      expect(await h.sql`select * from professional_career_entries`).toHaveLength(0);
      expect(await h.sql`select full_name,licence_number from application_versions where application_id=${applicationId}`).toMatchObject([{ full_name: "Synthetic User", licence_number: "PSY-12345" }]);
      await expect(h.sql`update professional_accounts set handle='not-owned' where account_id=${id}`).rejects.toMatchObject({ code: "23503" });
    } finally { await h.close(); }
  });
  it("T007 case collisions stop migration instead of choosing an owner", async () => {
    await expect(createBookingHarness(process.env, async sql => {
      // Deliberately malformed legacy data in a disposable schema: valid pre-006 constraints already prohibit this.
      await sql`alter table professional_accounts drop constraint professional_accounts_handle_check`;
      await sql`drop index professional_accounts_handle_unique`;
      const a = await reservationFixture({ sql } as BookingHarness, { beforePaymentMigration: true }), b = await reservationFixture({ sql } as BookingHarness, { beforePaymentMigration: true });
      await sql`update professional_accounts set handle=case when account_id=${a.professionalId} then 'Same.Handle' else 'same.handle' end where account_id in (${a.professionalId},${b.professionalId})`;
    })).rejects.toThrow("SQLSTATE=23505");
  });
  it("T007 historical migration files retain their pinned digests", async () => {
    const { verifyReviewedManifest } = await import("../booking/harness");
    await verifyReviewedManifest();
    expect(await readFile("drizzle/0014_professional_profile.sql", "utf8")).not.toMatch(/UPDATE.*(?:bookings|application_versions|profiles) SET/i);
  });
});
