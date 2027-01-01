import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { AppDb } from "@/lib/db/types";
import * as rules from "@/lib/validation/rules/booking-settings";
import { readSettings, saveSettings } from "@/lib/professional/settings";
import { createBookingHarness, type BookingHarness } from "../booking/harness";
import { bookingDb, reservationFixture, syntheticEditorActor } from "../booking/fixtures";

const complete = { priceIndividualMinor: 50000, priceCoupleMinor: 90000, policyAr: null, policyEn: "  Synthetic policy\nsecond line  ", holdHours: 24, acceptsShortNotice: false, instapayAddress: "name@instapay", vodafoneCashNumber: null };

describe("006 US2 shared draft and format rules", () => {
  const form = { ...complete, priceIndividualMinor: "500", priceCoupleMinor: "900", holdHours: "24" };
  it.each([
    ["priceIndividualMinor", "٥٠٠", 50000], ["priceIndividualMinor", "۵۰۰", 50000],
    ["priceCoupleMinor", "٩٠٠", 90000], ["priceCoupleMinor", "۹۰۰", 90000],
    ["holdHours", "٢٤", 24], ["holdHours", "۲۴", 24],
  ] as const)("normalises %s from %s", (field, text, expected) => {
    expect(rules.settingsFromForm({ ...form, [field]: text })).toMatchObject({ ok: true, value: { [field]: expected } });
  });
  it.each(["priceIndividualMinor", "priceCoupleMinor", "holdHours"] as const)("keeps strict whole-number syntax for %s", field => {
    for (const text of ["50.5", "٥٠٫٥", "۵۰.۵", "+50", "-٥٠", "+۲۴", "5e2", "٥e٢", "۲e۱", "5,000", "٥٬٠٠٠", "۵ ۰۰", "2_4"]) {
      expect(rules.settingsFromForm({ ...form, [field]: text })).toEqual({ ok: false, field });
    }
  });
  it("US2.1/3/18/20 preserves authored policies and absent prerequisites without invented values", () => {
    expect(rules.validateBookingSettings(complete)).toEqual({ ok: true, value: complete });
    const draft = { ...complete, priceIndividualMinor: null, priceCoupleMinor: null, policyEn: " \n ", instapayAddress: "" };
    const valid = rules.validateBookingSettings(draft);
    expect(valid).toMatchObject({ ok: true, value: { priceIndividualMinor: null, priceCoupleMinor: null, policyEn: null, instapayAddress: null } });
    if (valid.ok) expect(rules.paymentInstructions(valid.value)).toBeNull();
  });
  it.each([5000, 500000])("US2.1 inclusive price %s piastres", price => {
    expect(rules.validateBookingSettings({ ...complete, priceIndividualMinor: price, priceCoupleMinor: price }).ok).toBe(true);
  });
  it.each([0, 4999, 500001, 5050, 5000.1, NaN, Infinity, "", "50", undefined])("US2.19 refuses malformed nonblank price %s", price => {
    expect(rules.validateBookingSettings({ ...complete, priceIndividualMinor: price }).ok).toBe(false);
  });
  it.each([1, 72])("US2.1 accepts hold %s", holdHours => expect(rules.validateBookingSettings({ ...complete, holdHours }).ok).toBe(true));
  it.each([0, 73, 1.5, "24", null])("US2.19 refuses hold %s", holdHours => expect(rules.validateBookingSettings({ ...complete, holdHours }).ok).toBe(false));
  it("US2.19/20 policy 5000 accepted, 5001 refused, malformed opt-in and injected protected keys refused", () => {
    expect(rules.validateBookingSettings({ ...complete, policyEn: "x".repeat(5000) }).ok).toBe(true);
    expect(rules.validateBookingSettings({ ...complete, policyEn: "x".repeat(5001) })).toMatchObject({ ok: false, field: "policyEn" });
    for (const patch of [{ acceptsShortNotice: "false" }, { role: "admin" }, { approvalDecisionId: "injected" }]) expect(rules.validateBookingSettings({ ...complete, ...patch }).ok).toBe(false);
  });
  it("US2.20 whitespace-only policy is absent and form parsing preserves blank versus invalid prices", () => {
    expect(rules.validateBookingSettings({ ...complete, policyEn: " ".repeat(5001) })).toMatchObject({ ok: true, value: { policyEn: null } });
    for (const text of ["50", "5000"]) expect(rules.settingsFromForm({ ...complete, priceIndividualMinor: text, priceCoupleMinor: text, holdHours: "24" })).toMatchObject({ ok: true, value: { priceIndividualMinor: Number(text) * 100 } });
    expect(rules.settingsFromForm({ ...complete, priceIndividualMinor: " ", priceCoupleMinor: "", holdHours: "24" })).toMatchObject({ ok: true, value: { priceIndividualMinor: null, priceCoupleMinor: null } });
    for (const text of ["50.5", "5e2", "-50", "0x32"]) expect(rules.settingsFromForm({ ...complete, priceIndividualMinor: text, priceCoupleMinor: "50", holdHours: "24" })).toMatchObject({ ok: false, field: "priceIndividualMinor" });
    expect(rules.validateBookingSettings({ ...complete, instapayAddress: "\ufeffname@instapay" })).toMatchObject({ ok: false, field: "instapayAddress" });
  });
  it.each(["name@instapay", "name@InstaPay", "  name@instapay \n", "name+tag@instapay", `${"x".repeat(140)}@instapay`])("US2.22/24/29 B09 accepts format %s", address => {
    expect(rules.validateBookingSettings({ ...complete, instapayAddress: address })).toMatchObject({ ok: true, value: { instapayAddress: address.trim() } });
  });
  it.each(["@instapay", "name@@instapay", "first@last@instapay", "name@other", "name@instapay.example", "na me@instapay", "name\u200b@instapay", "name\u200e@instapay", "\u200bname@instapay", "name\u034f@instapay", "name\ufe0f@instapay", "name@in\u017ftapay", "https://pay.example/name@instapay", "pay.example/name@instapay", "name/tag@instapay"])("US2.25/26/27 B09 refuses entire save for %s even with a valid wallet", address => {
    expect(rules.validateBookingSettings({ ...complete, instapayAddress: address, vodafoneCashNumber: "01012345678" })).toMatchObject({ ok: false, field: "instapayAddress" });
  });
  it.each(["01012345678", "+20 10 1234-5678", "٠١٠١٢٣٤٥٦٧٨", "۰۱۰۱۲۳۴۵۶۷۸"])("US2.21 B10 normalises %s", number => {
    expect(rules.validateBookingSettings({ ...complete, vodafoneCashNumber: number })).toMatchObject({ ok: true, value: { vodafoneCashNumber: "+201012345678" } });
  });
  it("US2.10/11/12/28 one or both methods; neither is a draft; malformed wallet refused", () => {
    for (const patch of [{}, { instapayAddress: null, vodafoneCashNumber: "01012345678" }, { vodafoneCashNumber: "01012345678" }]) {
      const v = rules.validateBookingSettings({ ...complete, ...patch });
      expect(v.ok && rules.paymentInstructions(v.value)).toBeTruthy();
    }
    expect(rules.validateBookingSettings({ ...complete, vodafoneCashNumber: "123" })).toMatchObject({ ok: false, field: "vodafoneCashNumber" });
  });
});

describe("Settings failure diagnostics", () => {
  it.each(["read", "save"] as const)("%s logs only the label, error name and direct or wrapped SQLSTATE", async operation => {
    const submitted = { ...complete, policyAr: "سياسة اختبار خاصة", policyEn: "Private submitted policy", instapayAddress: "private-submission@instapay", vodafoneCashNumber: "+201012345678" };
    const privateText = JSON.stringify({ submitted, actorId: "private-owner-id", query: "update private_settings", connection: "postgres://private-connection" });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      for (const [metadata, code] of [
        [{ code: "23514" }, "23514"],
        [{ cause: { code: "40001", message: privateText } }, "40001"],
        [{ code: "23505", cause: { code: "40001" } }, "23505"],
        [{ code: privateText }, "none"],
        [{}, "none"],
      ] as const) {
        log.mockClear();
        const error = Object.assign(new Error(privateText), metadata, { query: privateText, parameters: submitted });
        const db = { transaction: vi.fn().mockRejectedValue(error) } as unknown as AppDb;
        const result = operation === "read"
          ? await readSettings(db, "private-owner-id", "private-owner-id")
          : await saveSettings(db, "private-owner-id", "private-owner-id", 0, submitted);
        expect(result).toEqual({ ok: false, error: "unavailable" });
        expect(log.mock.calls).toEqual([["[professional.settings]", "Error", code]]);
        const output = JSON.stringify(log.mock.calls);
        for (const value of Object.values(submitted)) if (value !== null) expect(output).not.toContain(String(value));
        for (const value of ["private-owner-id", "update private_settings", "postgres://private-connection", privateText]) expect(output).not.toContain(value);
      }
    } finally { log.mockRestore(); }
  });
});

describe.skipIf(process.env.SAKINAH_TEST_RUN_LOCAL_POSITIVE !== "1")("006 US2 persisted Settings", () => {
  let h: BookingHarness;
  beforeAll(async () => { h = await createBookingHarness(); });
  afterAll(async () => { if (h) { await h.close(); console.info("006 Settings runSchemasCleaned=true"); } });
  async function fixture() {
    const f = await reservationFixture(h), db = bookingDb(h.sql);
    const read = await readSettings(db, f.professionalId, f.professionalId);
    if (!read.ok) throw new Error("Expected synthetic Settings owner");
    return { ...f, db, current: read.settings, value: rules.settingsValues(read.settings) };
  }
  it("US2.1/3/6/20 owner saves both prices/policies/hold/opt-in atomically and reopens authored content", async () => {
    const f = await fixture();
    const value = { ...complete, priceIndividualMinor: 5000, priceCoupleMinor: 500000, holdHours: 72, acceptsShortNotice: true };
    const result = await saveSettings(f.db, f.professionalId, f.professionalId, f.current.editorVersion, value);
    expect(result).toMatchObject({ ok: true, settings: { ...value, editorVersion: 1, bookingTermsRevision: 2, ready: true } });
    expect(await readSettings(f.db, f.professionalId, f.professionalId)).toEqual(result);
  });
  it("US2.7 refuses each wrong actor and an unapproved self-owner without disclosing values", async () => {
    const f = await fixture(), other = await fixture();
    for (const id of [null, other.professionalId, f.reviewerId, ...(await Promise.all((["client", "applicant", "rejected", "admin"] as const).map(role => syntheticEditorActor(h, role)))).map(a => a.id)]) {
      expect(await readSettings(f.db, id, f.professionalId)).toEqual({ ok: false, error: "forbidden" });
      expect(await saveSettings(f.db, id, f.professionalId, 0, complete)).toEqual({ ok: false, error: "forbidden" });
      if (id && id !== other.professionalId && id !== f.reviewerId) expect(await readSettings(f.db, id, id)).toEqual({ ok: false, error: "forbidden" });
    }
    expect(await readSettings(f.db, f.professionalId, f.professionalId)).toMatchObject({ ok: true, settings: f.current });
  });
  it("US2.3/15 payment-only increments editor version, no-op and exact lost-response retry increment neither revision", async () => {
    const f = await fixture(), value = { ...f.value, instapayAddress: "new@InstaPay" };
    const saved = await saveSettings(f.db, f.professionalId, f.professionalId, 0, value);
    expect(saved).toMatchObject({ ok: true, settings: { editorVersion: 1, bookingTermsRevision: 1 } });
    expect(await saveSettings(f.db, f.professionalId, f.professionalId, 0, value)).toEqual(saved);
    expect(await saveSettings(f.db, f.professionalId, f.professionalId, 1, value)).toEqual(saved);
    expect(await saveSettings(f.db, f.professionalId, f.professionalId, 0, { ...value, policyEn: "Stale policy" })).toEqual({ ok: false, error: "stale" });
  });
  it("US2.19 malformed whole save and injected provenance change no account/application/revision", async () => {
    const f = await fixture();
    const before = await h.sql`select * from professional_accounts where account_id=${f.professionalId}`;
    const evidence = await h.sql`select * from application_versions where application_id=${f.applicationId}`;
    for (const patch of [{ instapayAddress: "pay.example/name@instapay" }, { role: "admin" }, { approvalDecisionId: f.decisionId }]) {
      expect(await saveSettings(f.db, f.professionalId, f.professionalId, 0, { ...f.value, priceIndividualMinor: 70000, ...patch })).toMatchObject({ ok: false, error: "invalid" });
    }
    expect(await h.sql`select * from professional_accounts where account_id=${f.professionalId}`).toEqual(before);
    expect(await h.sql`select * from application_versions where application_id=${f.applicationId}`).toEqual(evidence);
  });
  it("US2.3/23 storage failure after update rolls back all settings/editor/terms revision", async () => {
    const f = await fixture();
    expect(await saveSettings(f.db, f.professionalId, f.professionalId, 0, { ...f.value, priceIndividualMinor: 60000, instapayAddress: "new@instapay" }, async stage => {
      if (stage === "afterBookingWrite") throw new Error("Synthetic failure after Settings update");
    })).toEqual({ ok: false, error: "unavailable" });
    expect(await readSettings(f.db, f.professionalId, f.professionalId)).toEqual({ ok: true, settings: f.current });
  });
  it("US2.18/20/28 incomplete draft saves absent values and is visibly not ready", async () => {
    const f = await fixture();
    expect(await saveSettings(f.db, f.professionalId, f.professionalId, 0, { ...f.value, priceIndividualMinor: null, policyEn: " \n", instapayAddress: null })).toMatchObject({ ok: true, settings: { priceIndividualMinor: null, policyEn: null, instapayAddress: null, ready: false, bookingTermsRevision: 2 } });
  });
});
