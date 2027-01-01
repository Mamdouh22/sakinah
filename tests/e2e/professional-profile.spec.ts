import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { connectTestDatabase } from "../../src/lib/db/test-target";
import { createTestAccount, seedAppSession, type TestAccount } from "./support/accounts";
import { sessionCookiesWithId, type BrowserCookie } from "./support/session";
import { reservationFixture } from "../unit/booking/fixtures";
import type { BookingHarness } from "../unit/booking/harness";
import { LOCALES, VIEWPORTS, hasHorizontalOverflow, bookingKeyboardAndDigits } from "./helpers";
import ar from "../../messages/ar.json" with { type: "json" };
import en from "../../messages/en.json" with { type: "json" };
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

test.describe.configure({ mode: "serial" });
let owner: TestAccount, cookies: BrowserCookie[];
test.beforeAll(async () => {
  owner = await createTestAccount("professional", { fullName: "Account Evidence" });
  const sql = await connectTestDatabase(process.env);
  try {
    const f = await reservationFixture({ sql } as BookingHarness, { verified: true });
    // Synthetic approval uses the provider fixture's own account and the existing reviewer provenance.
    await sql`insert into professional_applications (id,account_id,professional_type,status,current_version,created_at,decided_at,updated_at)
      select gen_random_uuid(),${owner.id},professional_type,'approved',1,created_at,decided_at,updated_at from professional_applications where id=${f.applicationId}`;
    await sql`insert into application_versions (application_id,version_no,full_name,years_of_experience,specialty_codes,licence_number,terms_accepted_at,submitted_at)
      select p.id,1,'Approved Evidence',5,ARRAY['individual_therapy'],'PSY-12345',now(),now() from professional_applications p where p.account_id=${owner.id}`;
    await sql`insert into review_decisions (id,application_id,version_no,decision,identity_check,licence_check,decided_by,decided_at)
      select gen_random_uuid(),p.id,1,'approve',true,true,${f.reviewerId},now() from professional_applications p where p.account_id=${owner.id}`;
    await sql`insert into professional_accounts (account_id,approval_decision_id,approved_at)
      select ${owner.id},d.id,now() from review_decisions d join professional_applications p on p.id=d.application_id where p.account_id=${owner.id}`;
  } finally { await sql.end({ timeout: 5 }); }
  const login = await sessionCookiesWithId(owner.email, owner.password, "http://localhost:3005");
  if (!login.sessionId) throw new Error("Missing synthetic session");
  await seedAppSession(login.sessionId, owner.id);
  cookies = login.cookies;
});
test.beforeEach(async ({ page, baseURL }) => { expect(baseURL).toBe("http://localhost:3005"); await page.context().addCookies(cookies); });

for (const locale of LOCALES) for (const viewport of VIEWPORTS) {
  test(`US1 profile save/reopen/public ${locale.code} ${viewport.width}`, async ({ page }) => {
    const t = locale.code === "ar" ? ar.profileEditor : en.profileEditor;
    const sql = await connectTestDatabase(process.env);
    try {
      await sql`delete from professional_specialties where professional_id=${owner.id}`;
      await sql`delete from professional_career_entries where professional_id=${owner.id}`;
      await sql`update professional_accounts set public_display_name=null,years_of_experience=null,handle=null,bio=null,gender=null,editor_version=editor_version+1 where account_id=${owner.id}`;
    } finally { await sql.end({ timeout: 5 }); }
    await page.setViewportSize(viewport);
    await page.goto(`${locale.path}/pro/profile`);
    await expect(page.getByRole("heading", { name: t.heading })).toBeVisible();
    await expect(page.getByLabel(t.name, { exact: true })).toHaveValue("Approved Evidence");
    await page.getByLabel(t.name, { exact: true }).fill("Ab");
    await page.getByRole("button", { name: t.save, exact: true }).click();
    await expect(page.getByRole("status")).toHaveText(t.errors.name);
    await page.getByLabel(t.name, { exact: true }).fill("Nour");
    await page.getByLabel(t.experience, { exact: true }).fill("60");
    await page.getByLabel(t.handle, { exact: true }).fill(`profile-${locale.code}-${viewport.width}`);
    await page.getByLabel(t.bio, { exact: true }).fill("Authored biography remains in its original language.");
    await page.getByRole("button", { name: t.remove, exact: true }).click();
    await page.getByLabel(t.custom, { exact: true }).fill("CBT-I");
    await page.getByRole("button", { name: t.addCustom, exact: true }).click();
    await page.getByRole("button", { name: t.addCareer, exact: true }).click();
    await page.getByLabel(t.title, { exact: true }).fill("<b>Degree</b>");
    await page.getByLabel(t.institution, { exact: true }).fill("Synthetic College");
    await page.getByLabel(t.startYear, { exact: true }).fill("1900");
    await page.getByRole("button", { name: t.save, exact: true }).click();
    await expect(page.getByRole("status")).toHaveText(t.saved);
    await page.reload();
    await expect(page.getByLabel(t.name, { exact: true })).toHaveValue("Nour");
    // The saved career entry reopens as a read-only card; open it to reach its fields.
    await page.getByRole("button", { name: t.edit, exact: true }).click();
    await expect(page.getByLabel(t.title, { exact: true })).toHaveValue("<b>Degree</b>");
    await expect(page.getByLabel(t.endYear, { exact: true })).toHaveValue("");
    await bookingKeyboardAndDigits(page);
    expect(await hasHorizontalOverflow(page)).toBe(false);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.screenshot({ path: test.info().outputPath(`editor-${locale.code}-${viewport.width}.png`), fullPage: true });
    await page.goto(`${locale.path}/professionals/profile-${locale.code}-${viewport.width}`);
    await expect(page.getByRole("heading", { name: "Nour", exact: true })).toBeVisible();
    await expect(page.getByText("CBT-I", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "<b>Degree</b>", exact: true })).toBeVisible();
    await expect(page.locator("main b")).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText(/PSY-12345|@example.test|Approved Evidence|Account Evidence/);
    expect(await hasHorizontalOverflow(page)).toBe(false);
    await page.screenshot({ path: test.info().outputPath(`public-${locale.code}-${viewport.width}.png`), fullPage: true });
    await page.goto(`${locale.path}/professionals`);
    await page.getByRole("searchbox").fill("CBT-I");
    await expect(page.getByRole("heading", { name: "Nour", exact: true })).toBeVisible();
  });
}

for (const locale of LOCALES) for (const viewport of VIEWPORTS.filter(v => v.width !== 1280)) {
  test(`T015 Save feedback ${locale.code} ${viewport.width}`, async ({ page }) => {
    const t = locale.code === "ar" ? ar.profileEditor : en.profileEditor;
    const directory = resolve(".test-runs", process.env.SAKINAH_TEST_RUN_ID!, "review");
    mkdirSync(directory, { recursive: true });
    await page.setViewportSize(viewport);
    await page.goto(`${locale.path}/pro/profile`);
    const name = page.getByLabel(t.name, { exact: true });
    const save = page.getByRole("button", { name: t.save, exact: true });
    const status = page.getByRole("status");
    await name.fill("Nour Feedback");
    await save.click();
    await expect(status).toHaveText(t.saved);
    await expect(status).toBeInViewport({ ratio: 1 });
    await expect(save).toBeInViewport({ ratio: 1 });
    // Save and its status live in the page header now, so no scroll is needed to reach them.
    expect(await page.evaluate(() => window.scrollY)).toBeLessThan(10);
    await page.screenshot({ path: resolve(directory, `feedback-success-${locale.code}-${viewport.width}.png`), fullPage: false });
    const sql = await connectTestDatabase(process.env);
    try {
      const snapshot = async () => ({
        profile: await sql`select * from professional_accounts where account_id=${owner.id}`,
        specialties: await sql`select * from professional_specialties where professional_id=${owner.id} order by position`,
        career: await sql`select * from professional_career_entries where professional_id=${owner.id} order by position`,
      });
      const saved = await snapshot();
      expect(saved.profile[0].public_display_name).toBe("Nour Feedback");
      await name.fill("Ab");
      await save.click();
      await expect(status).toHaveText(t.errors.name);
      await expect(status).toBeInViewport({ ratio: 1 });
      await expect(save).toBeInViewport({ ratio: 1 });
      const link = page.getByRole("link", { name: t.goToError });
      await expect(link).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => window.scrollY)).toBeLessThan(10);
      await page.screenshot({ path: resolve(directory, `feedback-validation-${locale.code}-${viewport.width}.png`), fullPage: false });
      // Only after capturing the immediate result, use the keyboard to visit the invalid control.
      await save.focus();
      await page.keyboard.press("Shift+Tab");
      await expect(link).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(name).toBeFocused();
      await expect(name).toHaveAttribute("aria-invalid", "true");
      const errorId = await name.getAttribute("aria-describedby");
      expect(errorId).toBeTruthy();
      await expect(page.locator(`[id="${errorId}"]`)).toHaveText(t.errors.name);
      expect(await snapshot()).toEqual(saved);
      expect(await hasHorizontalOverflow(page)).toBe(false);
      await page.reload();
      await expect(name).toHaveValue("Nour Feedback");
    } finally { await sql.end({ timeout: 5 }); }
  });
}

test("US1 stale save, historical redirect and hidden-link refusal", async ({ page, context }) => {
  const t = en.profileEditor;
  await page.goto("/en/pro/profile");
  const other = await context.newPage();
  await other.goto("/en/pro/profile");
  await page.getByLabel(t.handle, { exact: true }).fill("profile-final");
  await page.getByRole("button", { name: t.save, exact: true }).click();
  await expect(page.getByRole("status")).toHaveText(t.saved);
  await other.getByLabel(t.name, { exact: true }).fill("Stale");
  await other.getByRole("button", { name: t.save, exact: true }).click();
  await expect(other.getByRole("status")).toHaveText(t.stale);
  await other.getByRole("button", { name: t.reload, exact: true }).click();
  await expect(other.getByLabel(t.handle, { exact: true })).toHaveValue("profile-final");
  await page.goto("/en/professionals/profile-en-1280");
  await expect(page).toHaveURL(/\/professionals\/profile-final$/);
  const sql = await connectTestDatabase(process.env);
  try { await sql`update profiles set role='client' where id=${owner.id}`; } finally { await sql.end({ timeout: 5 }); }
  await page.goto("/en/professionals/profile-en-1280");
  await expect(page.getByRole("status")).toHaveText(en.discovery.unavailable);
  await other.close();
});
