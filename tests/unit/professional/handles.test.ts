import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readProfile, saveProfile } from "@/lib/professional/repo";
import { handleOwner } from "@/lib/professional/handles";
import { readProfessional } from "@/lib/discovery/repo";
import { createBookingHarness, type BookingHarness } from "../booking/harness";
import { bookingDb, reservationFixture } from "../booking/fixtures";
import { profileInput } from "./persisted-fixtures";
import { validateProfessionalProfile } from "@/lib/validation/rules/professional-profile";
const validProfile = () => ({ publicDisplayName: "Nour", yearsOfExperience: 0, bio: "", gender: "", specialties: [{ kind: "custom", label: "CBT-I" }], career: [] });
it("US1.3/26–28/42: canonical handles and clearing; no reserved-name list", () => {
  for (const [handle, canonical] of [["AbC", "abc"], [" ABC._-12 ", "abc._-12"], ["admin", "admin"], ["", null]]) expect(validateProfessionalProfile({ ...validProfile(), handle })).toMatchObject({ ok: true, value: { handle: canonical } });
  for (const handle of ["ab", "a".repeat(31), "@abc", "علاج", "a/b"]) expect(validateProfessionalProfile({ ...validProfile(), handle }).ok).toBe(false);
});

describe.skipIf(process.env.SAKINAH_TEST_RUN_LOCAL_POSITIVE !== "1")("006 guarded handle ownership", () => {
  let h: BookingHarness;
  beforeAll(async () => { h = await createBookingHarness(); });
  afterAll(async () => { if (h) await h.close(); });
  it("US1.26–29/42: successive aliases, clear and reclaim remain owned; hidden profiles stay hidden", async () => {
    const db = bookingDb(h.sql), f = await reservationFixture(h);
    let version = 0;
    for (const handle of ["alias-a", "alias-b", "alias-c", "", "alias-a"]) {
      expect(await saveProfile(db, f.professionalId, f.professionalId, version++, { ...validProfile(), handle })).toMatchObject({ ok: true });
      expect(await readProfile(db, f.professionalId, f.professionalId)).toMatchObject({ ok: true, profile: { handle: handle || null } });
      for (const alias of ["alias-a", ...(version >= 2 ? ["alias-b"] : []), ...(version >= 3 ? ["alias-c"] : [])]) expect(await handleOwner(db, alias.toUpperCase())).toBe(f.professionalId);
    }
    await h.sql`update profiles set role='rejected' where id=${f.professionalId}`;
    expect(await readProfessional(db, (await handleOwner(db,"alias-b"))!)).toBeNull();
    expect(await h.sql`select * from professional_handles where professional_id=${f.professionalId}`).toHaveLength(3);
  });
  it("US1.28: concurrent cross-owner/case claims have one winner and no partial losing save", async () => {
    const a = await reservationFixture(h), b = await reservationFixture(h);
    const ca = await h.connection(), cb = await h.connection();
    const results = await Promise.all([
      saveProfile(bookingDb(ca), a.professionalId, a.professionalId, 0, { ...validProfile(), handle: "race-handle" }),
      saveProfile(bookingDb(cb), b.professionalId, b.professionalId, 0, { ...validProfile(), handle: "RACE-HANDLE" }),
    ]);
    expect(results.filter(r => r.ok)).toHaveLength(1);
    expect(results.filter(r => !r.ok)).toEqual([{ ok: false, error: "handleTaken" }]);
    const loser = results[0].ok ? b : a;
    expect(await readProfile(bookingDb(h.sql), loser.professionalId, loser.professionalId)).toMatchObject({ ok: true, profile: { handle: null, editorVersion: 0, publicDisplayName: "Synthetic User" } });
  });
  it("US1.1/4: same-owner stale concurrent saves cannot overwrite newer data", async () => {
    const f = await reservationFixture(h), a = await h.connection(), b = await h.connection();
    const result = await Promise.all([a,b].map((conn,i) => saveProfile(bookingDb(conn), f.professionalId, f.professionalId, 0, { ...validProfile(), publicDisplayName: i ? "Beta" : "Alpha" })));
    expect(result.filter(r => r.ok)).toHaveLength(1);
    expect(result.filter(r => !r.ok)).toEqual([{ ok: false, error: "stale" }]);
    const saved = await readProfile(bookingDb(h.sql), f.professionalId, f.professionalId);
    if (!saved.ok) throw new Error("Read failed");
    expect(await saveProfile(bookingDb(h.sql), f.professionalId, f.professionalId, saved.profile.editorVersion, profileInput(saved.profile))).toEqual(saved);
  });
});
