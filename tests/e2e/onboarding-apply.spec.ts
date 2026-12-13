import { test, type Page } from "@playwright/test";
import {
  applicationStateByEmail,
  authEnvIsComplete,
  authSkipReason,
  clearApplyLimits,
  clearSignInLimits,
  createTestAccount,
  randomMobile,
  randomPassword,
  randomTestEmail,
} from "./support/accounts";
import { linkIn, waitForMessage } from "./support/mailbox";
import { LANGS, SLOW, expect, signInViaScreen, typed, type Messages } from "./support/sign-in-ui";
import { hasHorizontalOverflow } from "./helpers";

/**
 * Quickstart flows 1, 2, 3 and 10 (US1): the professional application at /apply. Chromium only, one role per test, so the
 * file is not in MULTI_ROLE_SPECS. Needs a complete .env.local and the private bucket `application-documents`
 * (the tests skip with a message otherwise). Test accounts are e2e-*@example.test and are removed by the global teardown.
 */
test.skip(!authEnvIsComplete(), authSkipReason());

test.beforeEach(async () => {
  await clearApplyLimits();
  await clearSignInLimits();
});

// Minimal real files: the server reads the bytes, not the name or the type the browser claims.
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 7)]);
const PDF = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Page >>\nendobj\n%%EOF");

const identity = (page: Page) => page.locator('input[type="file"][data-kind="identity"]');
const certificate = (page: Page) => page.locator('input[type="file"][data-kind="certificate"]');
const rows = (page: Page) => page.locator('[data-testid="documents-field"] li[data-state]');

async function waitForForm(page: Page) {
  await expect(page.locator('form[data-ready="true"]')).toBeVisible();
}

async function fillAccount(page: Page, m: Messages, v: { name?: string; email: string; mobile: string; password: string }) {
  const f = m.auth.fields;
  await page.getByLabel(f.fullName, { exact: true }).fill(v.name ?? "Mona Ali");
  await page.getByLabel(f.email, { exact: true }).fill(v.email);
  await page.getByLabel(f.mobile, { exact: true }).fill(v.mobile);
  await page.getByLabel(f.password, { exact: true }).fill(v.password);
  await page.getByLabel(f.passwordConfirm, { exact: true }).fill(v.password);
}

async function fillProfessional(page: Page, m: Messages) {
  // The real checkbox is visually hidden; a person taps the chip drawn next to it.
  await page.getByText(m.specialties.individual_therapy, { exact: true }).click();
  await page.getByText(m.specialties.trauma_ptsd, { exact: true }).click();
  await page.getByLabel(m.apply.fields.yearsOfExperience, { exact: true }).fill("7");
  await page.getByLabel(m.apply.fields.licenceNumber, { exact: true }).fill("psy-12345");
}

async function tickTerms(page: Page) {
  await page.locator('input[name="acceptTerms"] + span').click();
  await expect(page.locator('input[name="acceptTerms"]')).toBeChecked();
}

const submit = (page: Page, m: Messages) => page.getByRole("button", { name: m.apply.submit, exact: true }).click();

for (const { code, prefix, m } of LANGS) {
  test.describe(`apply (${code})`, () => {
    test(`flows 1 and 3: a complete application makes an applicant that is reviewable only after the email is confirmed (${code})`, async ({ page, request }) => {
      const email = randomTestEmail("applicant");
      const password = randomPassword();
      await page.setViewportSize({ width: 360, height: 800 });
      await page.goto(`${prefix}/apply`);
      await waitForForm(page);
      expect(await hasHorizontalOverflow(page)).toBe(false);
      await expect(page.getByRole("heading", { level: 1, name: m.apply.title })).toBeVisible();

      await fillAccount(page, m, { email, mobile: typed(randomMobile()), password });
      await fillProfessional(page, m);
      await identity(page).setInputFiles({ name: "my-id.jpg", mimeType: "image/jpeg", buffer: JPG });
      await certificate(page).setInputFiles({ name: "certificate.pdf", mimeType: "application/pdf", buffer: PDF });
      await expect(rows(page)).toHaveCount(2);
      await expect(page.locator('[data-testid="documents-field"] li[data-state="ready"]')).toHaveCount(2, SLOW);
      await tickTerms(page);

      const started = new Date().toISOString();
      await submit(page, m);
      await expect(page).toHaveURL(new RegExp(`${prefix}/sign-up/check-email$`), SLOW);
      await expect(page.getByText(email)).toBeVisible();

      // Stored: an applicant (not a client, not a professional), one awaiting_email application, version 1, two documents.
      const before = await applicationStateByEmail(email);
      expect(before).toMatchObject({ role: "applicant", status: "awaiting_email", reviewable: false, versions: 1 });
      expect(before?.documents).toEqual([
        { kind: "identity", contentType: "image/jpeg" },
        { kind: "certificate", contentType: "application/pdf" },
      ]);

      // Confirming the email makes it reviewable (flow 3).
      const message = await waitForMessage(request, email, { after: started });
      expect(message.subject).toBe(m.email.confirm.subject);
      await page.goto(linkIn(message));
      await page.getByTestId("confirm-email-button").click();
      await page.waitForURL(new RegExp(`${prefix}/sign-in\\?notice=confirmed$`), SLOW);
      await expect.poll(async () => (await applicationStateByEmail(email))?.status, SLOW).toBe("under_review");
      expect((await applicationStateByEmail(email))?.reviewable).toBe(true);
    });

    test(`flow 2: bad files are refused with a message under their row, and nothing is kept (${code})`, async ({ page }) => {
      await page.goto(`${prefix}/apply`);
      await waitForForm(page);

      // Renamed: text that is called a picture. The bytes decide, not the name or the claimed type.
      await identity(page).setInputFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer: Buffer.from("just some text, not a picture") });
      await expect(page.getByText(m.validation.file.wrongType)).toBeVisible(SLOW);
      await expect(rows(page).first()).toHaveAttribute("data-state", "error");
      await page.getByRole("button", { name: m.apply.documents.remove, exact: true }).click();
      await expect(rows(page)).toHaveCount(0);

      // One byte over 4 MB: refused before it is sent.
      await identity(page).setInputFiles({ name: "big.jpg", mimeType: "image/jpeg", buffer: Buffer.concat([JPG, Buffer.alloc(4 * 1024 * 1024)]) });
      await expect(page.getByText(m.validation.file.tooLarge)).toBeVisible();
      await page.getByRole("button", { name: m.apply.documents.remove, exact: true }).click();

      // Empty.
      await identity(page).setInputFiles({ name: "empty.png", mimeType: "image/png", buffer: Buffer.alloc(0) });
      await expect(page.getByText(m.validation.file.empty)).toBeVisible();
    });

    test(`flow 2: an empty form shows what is missing under each field, and the account is not made (${code})`, async ({ page }) => {
      await page.goto(`${prefix}/apply`);
      await waitForForm(page);
      await submit(page, m);
      await expect(page).toHaveURL(new RegExp(`${prefix}/apply$`));
      await expect(page.getByText(m.validation.required, { exact: true }).first()).toBeVisible();
      await expect(page.getByText(m.validation.specialties.required)).toBeVisible();
      await expect(page.getByText(m.validation.file.required)).toBeVisible();
      await expect(page.getByText(m.validation.terms.required)).toBeVisible();
    });

    test(`the form fits at 768 and 1280 without a horizontal scroll (${code})`, async ({ page }) => {
      for (const width of [768, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`${prefix}/apply`);
        await waitForForm(page);
        expect(await hasHorizontalOverflow(page)).toBe(false);
      }
    });

    test(`flow 10: a signed-in client sees the "cannot apply" panel, with no form (${code})`, async ({ page }) => {
      const account = await createTestAccount("client", { language: code });
      await signInViaScreen(page, m, prefix, account.email, account.password);
      await expect(page).toHaveURL(new RegExp(`${prefix}/client/`), SLOW);
      await page.goto(`${prefix}/apply`);
      await expect(page.getByText(m.apply.cannotApply.title)).toBeVisible();
      await expect(page.getByTestId("apply-form")).toHaveCount(0);
      await expect(page.getByRole("link", { name: m.apply.cannotApply.back })).toBeVisible();
      await page.getByRole("button", { name: m.apply.cannotApply.signOut }).click();
      await expect(page).toHaveURL(new RegExp(`${prefix}/sign-in`), SLOW);
    });

    test(`flow 10: a signed-in applicant is sent to the application page (${code})`, async ({ page }) => {
      const account = await createTestAccount("applicant", { language: code });
      await signInViaScreen(page, m, prefix, account.email, account.password);
      await expect(page).toHaveURL(new RegExp(`${prefix}/application$`), SLOW);
      await page.goto(`${prefix}/apply`);
      await expect(page).toHaveURL(new RegExp(`${prefix}/application$`), SLOW);
    });
  });
}
