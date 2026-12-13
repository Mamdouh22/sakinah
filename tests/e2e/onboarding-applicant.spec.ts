import { test, type Page } from "@playwright/test";
import { applicationStateByEmail, authEnvIsComplete, authSkipReason, clearApplyLimits, clearSignInLimits, createTestAccount, seedApplication } from "./support/accounts";
import { LANGS, SLOW, expect, signInViaScreen } from "./support/sign-in-ui";
import { hasHorizontalOverflow } from "./helpers";

/**
 * Quickstart flows 4, 5, the applicant halves of 6 and 8 (US3, US6): what an applicant or a rejected account sees at each
 * outcome, and what they can do. The outcomes are written straight into the database (the admin screens come in Stage 5).
 * One role per test, so this file is not in MULTI_ROLE_SPECS: the admin account that "made" a decision is only a database row.
 * Chromium only. Needs a complete .env.local and the private bucket `application-documents` (skips with a message otherwise).
 */
test.skip(!authEnvIsComplete(), authSkipReason());
// Each test signs in through the screen (about 1.5 s) and loads several pages against the live project.
test.describe.configure({ timeout: 240_000 });

const BASE = "http://localhost:3000";
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 9)]);
const identity = (page: Page) => page.locator('input[type="file"][data-kind="identity"]');

test.beforeEach(async () => {
  await clearApplyLimits();
  await clearSignInLimits();
});

async function signedIn(browser: import("@playwright/test").Browser, m: (typeof LANGS)[number]["m"], prefix: string, account: { email: string; password: string }) {
  const context = await browser.newContext({ baseURL: BASE });
  const page = await context.newPage();
  await signInViaScreen(page, m, prefix, account.email, account.password);
  await expect(page).toHaveURL(new RegExp(`${prefix}/application$`), SLOW);
  return { context, page };
}

for (const { code, prefix, m } of LANGS) {
  test.describe(`applicant side (${code})`, () => {
    test(`flow 4: under review shows the date received, one working day, the notified email and the owner's documents (${code})`, async ({ browser, request }) => {
      const account = await createTestAccount("applicant", { fullName: "Mona Ali", language: code });
      const seeded = await seedApplication(account, { status: "under_review", certificates: 1 });
      const { context, page } = await signedIn(browser, m, prefix, account);
      await page.setViewportSize({ width: 360, height: 800 });
      await page.goto(`${prefix}/application`);

      await expect(page.getByTestId("application-heading")).toHaveText(m.application.heading);
      const lines = page.getByTestId("application-lines");
      await expect(lines).toContainText(m.application.answerTime);
      await expect(lines).toContainText(account.email);
      await expect(lines).toContainText(m.application.received.split("{date}")[0]);
      await expect(lines).toContainText(m.apply.types.therapist);
      expect(await hasHorizontalOverflow(page)).toBe(false);

      // Flow 8 (applicant half): each current document has an Open link that opens in a new tab and never holds a storage address.
      const open = page.getByTestId("document-list").getByRole("link");
      await expect(open).toHaveCount(2);
      const first = open.first();
      await expect(first).toHaveAttribute("target", "_blank");
      await expect(first).toHaveAttribute("rel", /noopener/);
      await expect(first).toHaveAttribute("rel", /noreferrer/);
      await expect(first).toHaveAttribute("href", `/api/documents/${seeded.identityId}`);
      expect(await page.content()).not.toContain("/storage/v1/");
      expect(await page.locator("img, iframe, embed, object").count()).toBe(0);

      // The owner gets a 302 to a short-lived address; nothing is cached or leaked through the referrer.
      const own = await page.request.get(`/api/documents/${seeded.identityId}`, { maxRedirects: 0 });
      expect(own.status()).toBe(302);
      expect(own.headers()["cache-control"]).toBe("no-store");
      expect(own.headers()["referrer-policy"]).toBe("no-referrer");
      expect(own.headers()["location"]).toContain("/storage/v1/");

      // A visitor with no session gets the same 404 as an id that does not exist.
      const visitor = await request.get(`${BASE}/api/documents/${seeded.identityId}`, { maxRedirects: 0 });
      const missing = await request.get(`${BASE}/api/documents/00000000-0000-4000-8000-000000000000`, { maxRedirects: 0 });
      expect(visitor.status()).toBe(404);
      expect(missing.status()).toBe(404);

      // Signing in again on a second browser shows the same page.
      const second = await signedIn(browser, m, prefix, account);
      await expect(second.page.getByTestId("application-heading")).toHaveText(m.application.heading);
      await second.context.close();

      // Stage 1 gate: other areas still send the person back here.
      await page.goto(`${prefix}/pro/calendar`);
      await expect(page).toHaveURL(new RegExp(`${prefix}/application$`));
      await context.close();
    });

    test(`flow 5: needs more information shows the message and an update form with no email or mobile field (${code})`, async ({ browser }) => {
      const message = "Please send a clearer scan of the identity document.";
      const account = await createTestAccount("applicant", { fullName: "Mona Ali", language: code });
      await seedApplication(account, { status: "needs_info", message, certificates: 2 });
      const { context, page } = await signedIn(browser, m, prefix, account);

      for (const width of [360, 768, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`${prefix}/application`);
        await expect(page.getByTestId("application-heading")).toHaveText(m.application.needsInfo.heading);
        expect(await hasHorizontalOverflow(page), `needs info at ${width}`).toBe(false);
      }
      const quote = page.getByTestId("application-quote");
      await expect(quote).toContainText(m.application.messageLabel);
      await expect(quote).toContainText(message);

      await page.getByTestId("application-action").getByRole("link").click();
      await expect(page).toHaveURL(new RegExp(`${prefix}/application/update$`));
      await expect(page.locator('form[data-ready="true"]')).toBeVisible();
      // No email or mobile field exists (owner decision 4).
      await expect(page.locator('input[name="email"], input[name="mobile"], input[type="email"], input[type="tel"]')).toHaveCount(0);
      await expect(page.getByLabel(m.auth.fields.email, { exact: true })).toHaveCount(0);
      await expect(page.getByLabel(m.auth.fields.mobile, { exact: true })).toHaveCount(0);
      for (const width of [360, 768, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        expect(await hasHorizontalOverflow(page), `update form at ${width}`).toBe(false);
      }

      // Change the name, replace the identity document and drop one certificate, then send.
      await page.getByLabel(m.auth.fields.fullName, { exact: true }).fill("Mona Ali Hassan");
      await identity(page).setInputFiles({ name: "new-id.jpg", mimeType: "image/jpeg", buffer: JPG });
      await expect(page.locator('[data-testid="documents-field"] li[data-state="ready"]')).toHaveCount(1, SLOW);
      await page.getByTestId("document-list").getByRole("button", { name: m.application.documents.remove, exact: true }).first().click();
      await page.getByRole("button", { name: m.application.update.submit, exact: true }).click();

      await expect(page).toHaveURL(new RegExp(`${prefix}/application$`), SLOW);
      await expect(page.getByTestId("application-heading")).toHaveText(m.application.heading);
      await expect(page.locator("header").getByTestId("person-name")).toHaveText("Mona Ali Hassan");
      const after = await applicationStateByEmail(account.email);
      expect(after).toMatchObject({ role: "applicant", status: "under_review", versions: 2 });
      // The replaced identity file and the dropped certificate stay stored (history), and the page lists only the current ones.
      expect(after?.documents.filter((d) => d.kind === "identity")).toHaveLength(2);
      await expect(page.getByTestId("document-list").getByRole("link")).toHaveCount(2);
      await context.close();
    });

    test(`flow 5: rejected shows the reason and lets the person apply again with no account details (${code})`, async ({ browser }) => {
      const reason = "The licence could not be verified.";
      const account = await createTestAccount("rejected", { fullName: "Mona Ali", language: code });
      await seedApplication(account, { status: "rejected", message: reason });
      const { context, page } = await signedIn(browser, m, prefix, account);
      await page.setViewportSize({ width: 360, height: 800 });
      await page.goto(`${prefix}/application`);

      await expect(page.getByTestId("application-heading")).toHaveText(m.application.rejected.heading);
      await expect(page.getByTestId("application-quote")).toContainText(m.application.reasonLabel);
      await expect(page.getByTestId("application-quote")).toContainText(reason);
      expect(await hasHorizontalOverflow(page)).toBe(false);

      await page.getByTestId("application-action").getByRole("link").click();
      await expect(page).toHaveURL(new RegExp(`${prefix}/application/reapply$`));
      await expect(page.locator('form[data-ready="true"]')).toBeVisible();
      // Application details only: the account's name, email, mobile and password are not asked again.
      await expect(page.getByLabel(m.auth.fields.fullName, { exact: true })).toHaveCount(0);
      await expect(page.locator('input[type="email"], input[type="tel"], input[type="password"]')).toHaveCount(0);

      await page.getByText(m.specialties.couples_therapy, { exact: true }).click();
      await page.getByLabel(m.apply.fields.yearsOfExperience, { exact: true }).fill("9");
      await identity(page).setInputFiles({ name: "id.jpg", mimeType: "image/jpeg", buffer: JPG });
      await expect(page.locator('[data-testid="documents-field"] li[data-state="ready"]')).toHaveCount(1, SLOW);
      await page.locator('input[name="acceptTerms"] + span').click();
      await page.getByRole("button", { name: m.application.reapply.submit, exact: true }).click();

      await expect(page).toHaveURL(new RegExp(`${prefix}/application$`), SLOW);
      await expect(page.getByTestId("application-heading")).toHaveText(m.application.heading);
      // New application, reviewable at once, role back to applicant; the earlier one stays on record.
      const after = await applicationStateByEmail(account.email);
      expect(after).toMatchObject({ role: "applicant", status: "under_review", reviewable: true, versions: 1 });
      await context.close();
    });

    test(`the update and reapply pages are closed in the wrong state (${code})`, async ({ browser }) => {
      const applicant = await createTestAccount("applicant", { fullName: "Mona Ali", language: code });
      await seedApplication(applicant, { status: "under_review" });
      const one = await signedIn(browser, m, prefix, applicant);
      for (const path of ["/application/update", "/application/reapply"]) {
        await one.page.goto(`${prefix}${path}`);
        await expect(one.page, `applicant under review opening ${path}`).toHaveURL(new RegExp(`${prefix}/application$`));
      }
      await one.context.close();

      const rejected = await createTestAccount("rejected", { fullName: "Mona Ali", language: code });
      await seedApplication(rejected, { status: "rejected", message: "The licence could not be verified." });
      const two = await signedIn(browser, m, prefix, rejected);
      await two.page.goto(`${prefix}/application/update`);
      await expect(two.page).toHaveURL(new RegExp(`${prefix}/application$`));
      await two.context.close();
    });
  });
}

test("an account with no application row sees the neutral under-review page, never an error", async ({ browser }) => {
  const account = await createTestAccount("applicant", { fullName: "Mona Ali" });
  const { context, page } = await signedIn(browser, LANGS[1].m, "/en", account);
  await expect(page.getByTestId("application-heading")).toHaveText(LANGS[1].m.application.heading);
  await expect(page.getByText(LANGS[1].m.application.body)).toBeVisible();
  await context.close();
});
