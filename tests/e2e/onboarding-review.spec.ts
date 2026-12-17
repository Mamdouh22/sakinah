import { test, type Browser, type APIRequestContext, type Page } from "@playwright/test";
import {
  applicationStateByEmail,
  authEnvIsComplete,
  authSkipReason,
  clearApplyLimits,
  clearSignInLimits,
  createTestAccount,
  profileRoleByEmail,
  randomMobile,
  randomPassword,
  randomTestEmail,
  seedApplication,
} from "./support/accounts";
import { countMessages, linkIn, waitForMessage } from "./support/mailbox";
import { LANGS, SLOW, expect, signInViaScreen, typed, type Messages } from "./support/sign-in-ui";
import { hasHorizontalOverflow } from "./helpers";

/**
 * Quickstart flows 6 to 9 (US2): the admin lists reviewable applications, opens one, opens its documents, ticks the checks
 * and approves, asks for more information, or rejects; the applicant sees the outcome; a second admin window is told the
 * application was already decided; an approved applicant enters the workspace on the next request without signing out.
 * It signs in as applicant, admin and professional, so the file is in MULTI_ROLE_SPECS (playwright.config.ts). Chromium only.
 * Needs a complete .env.local and the private bucket `application-documents` (skips with a message otherwise).
 */
test.skip(!authEnvIsComplete(), authSkipReason());
// Several sign-ins and page loads against the live project in every test.
test.describe.configure({ timeout: 300_000 });

const BASE = "http://localhost:3000";
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 7)]);
const PDF = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Page >>\nendobj\n%%EOF");

test.beforeEach(async () => {
  await clearApplyLimits();
  await clearSignInLimits();
});

/** The name rule allows letters only, so a random part of a name is letters too. */
const letters = (n: number) => Array.from({ length: n }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join("");

const identityInput = (page: Page) => page.locator('input[type="file"][data-kind="identity"]');
const certificateInput = (page: Page) => page.locator('input[type="file"][data-kind="certificate"]');

/** Applies through the public form (as in onboarding-apply.spec.ts) and confirms the email from the dev mailbox. */
async function applyAndConfirm(browser: Browser, request: APIRequestContext, lang: (typeof LANGS)[number], name: string) {
  const { prefix, m } = lang;
  const email = randomTestEmail("applicant");
  const password = randomPassword();
  const context = await browser.newContext({ baseURL: BASE });
  const page = await context.newPage();
  await page.goto(`${prefix}/apply`);
  await expect(page.locator('form[data-ready="true"]')).toBeVisible();
  const f = m.auth.fields;
  await page.getByLabel(f.fullName, { exact: true }).fill(name);
  await page.getByLabel(f.email, { exact: true }).fill(email);
  await page.getByLabel(f.mobile, { exact: true }).fill(typed(randomMobile()));
  await page.getByLabel(f.password, { exact: true }).fill(password);
  await page.getByLabel(f.passwordConfirm, { exact: true }).fill(password);
  await page.getByText(m.specialties.individual_therapy, { exact: true }).click();
  await page.getByText(m.specialties.trauma_ptsd, { exact: true }).click();
  await page.getByLabel(m.apply.fields.yearsOfExperience, { exact: true }).fill("7");
  await page.getByLabel(m.apply.fields.licenceNumber, { exact: true }).fill("psy-12345");
  await identityInput(page).setInputFiles({ name: "my-id.jpg", mimeType: "image/jpeg", buffer: JPG });
  await certificateInput(page).setInputFiles({ name: "certificate.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(page.locator('[data-testid="documents-field"] li[data-state="ready"]')).toHaveCount(2, SLOW);
  await page.locator('input[name="acceptTerms"] + span').click();
  const started = new Date().toISOString();
  await page.getByRole("button", { name: m.apply.submit, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${prefix}/sign-up/check-email$`), SLOW);

  const message = await waitForMessage(request, email, { after: started });
  await page.goto(linkIn(message));
  await page.getByTestId("confirm-email-button").click();
  await page.waitForURL(new RegExp(`${prefix}/sign-in\\?notice=confirmed$`), SLOW);
  await expect.poll(async () => (await applicationStateByEmail(email))?.status, SLOW).toBe("under_review");

  // The applicant stays signed in in this window for the rest of the test.
  await signInViaScreen(page, m, prefix, email, password);
  await expect(page).toHaveURL(new RegExp(`${prefix}/application$`), SLOW);
  return { context, page, email };
}

async function signedInAs(browser: Browser, m: Messages, prefix: string, account: { email: string; password: string }, landing: string) {
  const context = await browser.newContext({ baseURL: BASE });
  const page = await context.newPage();
  await signInViaScreen(page, m, prefix, account.email, account.password);
  await expect(page).toHaveURL(new RegExp(`${prefix}${landing}$`), SLOW);
  return { context, page };
}

const decisionForm = (page: Page) => page.locator('[data-testid="decision-form"][data-ready="true"]');
const tickIdentity = (page: Page) => page.locator('input[name="identityCheck"] + span').click();
const choose = (page: Page, decision: "approve" | "needs_info" | "reject") => page.locator(`[data-decision="${decision}"]`).click();

for (const lang of LANGS) {
  const { code, prefix, m } = lang;

  test(`flows 6 and 9: apply, confirm, review, approve; the second window is told it was decided; the applicant enters the workspace (${code})`, async ({ browser, request }) => {
    const name = `Review Person ${letters(6)}`;
    const applicant = await applyAndConfirm(browser, request, lang, name);
    const admin = await createTestAccount("admin", { fullName: "Review Admin", language: code });

    // The admin lands on /admin, follows the link inside the admin area, finds the application and opens it.
    const one = await signedInAs(browser, m, prefix, admin, "/admin");
    await one.page.setViewportSize({ width: 1280, height: 900 });
    await one.page.getByTestId("applications-link").click();
    await expect(one.page).toHaveURL(new RegExp(`${prefix}/admin/applications$`));
    const row = one.page.getByTestId("applications-row").filter({ hasText: name });
    await expect(row).toHaveCount(1);
    await expect(row).toHaveAttribute("data-status", "under_review");
    await row.getByRole("link", { name }).click();
    await expect(one.page).toHaveURL(new RegExp(`${prefix}/admin/applications/[0-9a-f-]{36}$`));
    const reviewUrl = one.page.url();

    // Details, the licence number and the documents are on the page; no storage address is.
    await expect(one.page.getByTestId("review-name")).toHaveText(name);
    await expect(one.page.getByTestId("review-licence")).toContainText("PSY-12345");
    const documents = one.page.getByTestId("document-list").getByRole("link");
    await expect(documents).toHaveCount(2);
    expect(await one.page.content()).not.toContain("/storage/v1/");
    const href = await documents.first().getAttribute("href");
    const opened = await one.page.request.get(href!, { maxRedirects: 0 });
    expect(opened.status()).toBe(302);
    expect(opened.headers()["cache-control"]).toBe("no-store");
    expect(opened.headers()["location"]).toContain("/storage/v1/");

    // A second admin window opens the same application before anything is decided.
    const two = await signedInAs(browser, m, prefix, admin, "/admin");
    await two.page.goto(reviewUrl);
    await expect(decisionForm(two.page)).toBeVisible();

    // Approval needs the identity check: without it the message appears and nothing is stored.
    await expect(decisionForm(one.page)).toBeVisible();
    await choose(one.page, "approve");
    await one.page.getByRole("button", { name: m.adminApplications.decision.confirm.approve, exact: true }).click();
    await expect(one.page.getByText(m.adminApplications.errors.review.identityCheckRequired)).toBeVisible();
    expect((await applicationStateByEmail(applicant.email))?.status).toBe("under_review");

    // With the check ticked (the licence check is left unticked on purpose: it is not required) the decision is stored.
    await tickIdentity(one.page);
    await one.page.getByRole("button", { name: m.adminApplications.decision.confirm.approve, exact: true }).click();
    await expect(one.page).toHaveURL(new RegExp(`${prefix}/admin/applications\\?decided=approve$`), SLOW);
    await expect(one.page.getByText(m.adminApplications.decision.done.approve)).toBeVisible();
    await expect(one.page.getByTestId("applications-row").filter({ hasText: name })).toHaveAttribute("data-status", "approved");
    expect(await applicationStateByEmail(applicant.email)).toMatchObject({ role: "professional", status: "approved" });

    // The second window decides the same application a moment later: it is told, and the first decision stands.
    await choose(two.page, "reject");
    await two.page.getByLabel(m.adminApplications.decision.reasonLabel.reject, { exact: true }).fill("A second decision that must not be stored.");
    await two.page.getByRole("button", { name: m.adminApplications.decision.confirm.reject, exact: true }).click();
    await expect(two.page.getByText(m.adminApplications.errors.review.alreadyDecided)).toBeVisible(SLOW);
    expect(await profileRoleByEmail(applicant.email)).toBe("professional");

    // Stage 6: exactly one email per event. The approval sent one "approved" email in the applicant's language, and the
    // refused second decision sent no "rejected" email. The "application waiting" email goes to the admin address when the
    // owner has set it (owner-setup step 4).
    const approvedSubject = m.email.application.approved.subject;
    await expect.poll(() => countMessages(applicant.email, approvedSubject), SLOW).toBe(1);
    const approvedMail = await waitForMessage(request, applicant.email, { timeoutMs: 15_000 });
    expect(approvedMail.subject).toBe(approvedSubject);
    expect(approvedMail.text).not.toContain("/api/documents");
    expect(approvedMail.text).not.toContain("PSY-12345");
    expect(await countMessages(applicant.email, m.email.application.rejected.subject)).toBe(0);
    const adminAddress = process.env.ADMIN_NOTIFICATION_EMAIL;
    if (adminAddress) expect(await countMessages(adminAddress, LANGS[0].m.email.application.ready.subject)).toBeGreaterThanOrEqual(1);

    // The approved person enters the workspace on the next request, without signing out. The decided application shows no form.
    await applicant.page.goto(`${prefix}/pro/calendar`);
    await expect(applicant.page).toHaveURL(new RegExp(`${prefix}/pro/calendar$`));
    await applicant.page.goto(`${prefix}/application`);
    await expect(applicant.page).toHaveURL(new RegExp(`${prefix}/pro/calendar$`));
    await one.page.goto(reviewUrl);
    await expect(one.page.getByTestId("review-closed")).toBeVisible();
    await expect(one.page.getByTestId("decision-form")).toHaveCount(0);

    for (const context of [applicant.context, one.context, two.context]) await context.close();
  });

  test(`flows 7 and 8: more information and rejection store a reason the applicant reads; others cannot open the screens (${code})`, async ({ browser, request }) => {
    const admin = await createTestAccount("admin", { fullName: "Review Admin", language: code });
    const askName = `Ask ${letters(6)}`;
    const turnName = `Turn ${letters(6)}`;
    const ask = await createTestAccount("applicant", { fullName: askName, language: code });
    const turn = await createTestAccount("applicant", { fullName: turnName, language: code });
    await seedApplication(ask, { status: "under_review", certificates: 1, fullName: askName });
    await seedApplication(turn, { status: "under_review", certificates: 1, fullName: turnName });
    const { context, page } = await signedInAs(browser, m, prefix, admin, "/admin");

    // Layout at the three widths: no sideways scroll on the list or the review screen.
    await page.goto(`${prefix}/admin/applications`);
    await expect(page.getByTestId("applications-list")).toBeVisible();
    for (const width of [360, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await hasHorizontalOverflow(page), `list at ${width}`).toBe(false);
    }

    // The filter narrows the list. The project may hold approved applications from earlier tests, so the check is that
    // every row shown has the chosen status and that the two new applications are not among the approved ones.
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.getByRole("radio", { name: m.adminApplications.filters.approved, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${prefix}/admin/applications\\?status=approved$`));
    await expect(page.getByTestId("applications-list").or(page.getByTestId("applications-empty"))).toBeVisible();
    await expect(page.locator('[data-testid="applications-row"]:not([data-status="approved"])')).toHaveCount(0);
    await expect(page.getByTestId("applications-row").filter({ hasText: askName })).toHaveCount(0);
    await page.getByRole("radio", { name: m.adminApplications.filters.under_review, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${prefix}/admin/applications\\?status=under_review$`));
    await expect(page.getByTestId("applications-row").filter({ hasText: askName })).toHaveCount(1);
    await expect(page.locator('[data-testid="applications-row"]:not([data-status="under_review"])')).toHaveCount(0);

    // More information: a short reason is refused with the shared message; a good one is stored and shown to the applicant.
    await page.getByTestId("applications-row").filter({ hasText: askName }).getByRole("link", { name: askName }).click();
    for (const width of [360, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await hasHorizontalOverflow(page), `review at ${width}`).toBe(false);
    }
    await expect(decisionForm(page)).toBeVisible();
    await choose(page, "needs_info");
    const box = page.getByLabel(m.adminApplications.decision.reasonLabel.needs_info, { exact: true });
    await box.fill("too short");
    await page.getByRole("button", { name: m.adminApplications.decision.confirm.needs_info, exact: true }).click();
    await expect(page.getByText(m.validation.reason.tooShort)).toBeVisible();
    const message = "Please send a clearer scan of the identity document.";
    await box.fill(message);
    await page.getByRole("button", { name: m.adminApplications.decision.confirm.needs_info, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${prefix}/admin/applications\\?decided=needs_info$`), SLOW);
    await expect(page.getByText(m.adminApplications.decision.done.needs_info)).toBeVisible();
    expect(await applicationStateByEmail(ask.email)).toMatchObject({ role: "applicant", status: "needs_info" });

    // Reject: the account stays, with the role rejected and the reason stored.
    await page.getByTestId("applications-row").filter({ hasText: turnName }).getByRole("link", { name: turnName }).click();
    await expect(decisionForm(page)).toBeVisible();
    await choose(page, "reject");
    const reason = "The licence could not be verified.";
    await page.getByLabel(m.adminApplications.decision.reasonLabel.reject, { exact: true }).fill(reason);
    await page.getByRole("button", { name: m.adminApplications.decision.confirm.reject, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${prefix}/admin/applications\\?decided=reject$`), SLOW);
    expect(await applicationStateByEmail(turn.email)).toMatchObject({ role: "rejected", status: "rejected" });
    await context.close();

    // Stage 6: one email each, with the admin's own words quoted and no document link or licence number inside.
    await expect.poll(() => countMessages(ask.email, m.email.application.needsInfo.subject), SLOW).toBe(1);
    await expect.poll(() => countMessages(turn.email, m.email.application.rejected.subject), SLOW).toBe(1);
    const askedMail = await waitForMessage(request, ask.email, { timeoutMs: 15_000 });
    expect(askedMail.text).toContain(message);
    expect(askedMail.text).not.toContain("PSY-12345");
    expect(askedMail.text).not.toContain("/api/documents");
    const turnedMail = await waitForMessage(request, turn.email, { timeoutMs: 15_000 });
    expect(turnedMail.text).toContain(reason);

    // The applicants read the outcome on their own page.
    const asked = await signedInAs(browser, m, prefix, ask, "/application");
    await expect(asked.page.getByTestId("application-heading")).toHaveText(m.application.needsInfo.heading);
    await expect(asked.page.getByTestId("application-quote")).toContainText(message);
    await asked.context.close();
    const turned = await signedInAs(browser, m, prefix, turn, "/application");
    await expect(turned.page.getByTestId("application-heading")).toHaveText(m.application.rejected.heading);
    await expect(turned.page.getByTestId("application-quote")).toContainText(reason);

    // Flow 8: an applicant cannot open the admin screens or someone else's documents.
    await turned.page.goto(`${prefix}/admin/applications`);
    await expect(turned.page).toHaveURL(new RegExp(`${prefix}/application$`));
    const visitor = await request.get(`${BASE}/api/documents/00000000-0000-4000-8000-000000000000`, { maxRedirects: 0 });
    expect(visitor.status()).toBe(404);
    await turned.context.close();
  });
}

test("a signed-out visitor, a client and a professional cannot open the admin applications screens", async ({ browser }) => {
  const page = await (await browser.newContext({ baseURL: BASE })).newPage();
  await page.goto("/admin/applications");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fadmin%2Fapplications$/);

  for (const role of ["client", "professional"] as const) {
    const account = await createTestAccount(role, { fullName: "Mona Ali" });
    const landing = role === "client" ? "/client/next-session" : "/pro/calendar";
    const signed = await signedInAs(browser, LANGS[1].m, "/en", account, landing);
    await signed.page.goto("/en/admin/applications");
    await expect(signed.page, `${role} opening the list`).toHaveURL(new RegExp(`/en${landing}$`));
    await signed.context.close();
  }
});
