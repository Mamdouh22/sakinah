import { test } from "@playwright/test";
import { authEnvIsComplete, authSkipReason, clearResetLimits, clearSignInLimits, createTestAccount, sessionRows } from "./support/accounts";
import { linkIn, waitForMessage } from "./support/mailbox";
import { PUBLISHABLE_SKIP, publishableKeyAvailable, signInContext, signInResult } from "./support/session";
import { LANGS, SLOW, arabicDigits, en, expect, typed } from "./support/sign-in-ui";

/**
 * Quickstart flows 9 and 10 (US3): forgot password from an email and from a mobile number, the neutral answer, the
 * single-use one-hour link, the new password, other sessions ending, and the "changed" notice. Chromium only. Needs a
 * complete .env.local (skips with a message otherwise). Test accounts are e2e-*@example.test and are removed by the
 * global teardown. Serial: every test asks for resets from one address, so they must not run side by side.
 */
test.describe.configure({ mode: "serial" });
test.skip(!authEnvIsComplete(), authSkipReason());

test.beforeEach(async () => {
  await clearResetLimits();
  await clearSignInLimits();
});

const BASE = "http://localhost:3000";
const NEW_PASSWORD = "Newpass456";

async function askForLink(page: import("@playwright/test").Page, m: (typeof LANGS)[number]["m"], prefix: string, identifier: string) {
  await page.goto(`${prefix}/forgot-password`);
  await expect(page.locator('form[data-ready="true"]')).toBeVisible();
  await page.getByLabel(m.auth.fields.identifier, { exact: true }).fill(identifier);
  await page.getByRole("button", { name: m.auth.forgot.submit, exact: true }).click();
  await expect(page.getByText(m.auth.resetSent)).toBeVisible(SLOW);
}

async function saveNewPassword(page: import("@playwright/test").Page, m: (typeof LANGS)[number]["m"], password: string, confirm = password) {
  await page.getByLabel(m.auth.fields.newPassword, { exact: true }).fill(password);
  await page.getByLabel(m.auth.fields.newPasswordConfirm, { exact: true }).fill(confirm);
  await page.getByTestId("reset-submit").click();
}

for (const { code, prefix, m } of LANGS) {
  test(`flow 9 (${code}): reset by email and by mobile, one email each, link used once, old password stops`, async ({ page, request }) => {
    const account = await createTestAccount("client", { fullName: "Mona Ali", language: code });
    const old = account.password;

    // By email: the email arrives at the account address, in this language.
    const startedEmail = new Date().toISOString();
    await askForLink(page, m, prefix, account.email);
    const message = await waitForMessage(request, account.email, { after: startedEmail });
    expect(message.subject).toBe(m.email.reset.subject);
    const link = linkIn(message);
    expect(new URL(link).pathname).toBe(`${prefix}/reset-password`);

    // By mobile: the same account email gets the email (never a mobile number). Wait out the one-per-minute gap by clearing the counter.
    await clearResetLimits();
    const startedMobile = new Date().toISOString();
    await askForLink(page, m, prefix, typed(account.mobile));
    const second = await waitForMessage(request, account.email, { after: startedMobile });
    const secondLink = linkIn(second);
    expect(secondLink).not.toBe(link);

    // The newer link replaced the older one.
    await page.goto(link);
    await expect(page.getByTestId("link-invalid")).toBeVisible(SLOW);

    // Opening the newer link does not use it up; a typing mistake does not either.
    await page.goto(secondLink);
    await expect(page.getByRole("heading", { name: m.auth.reset.title })).toBeVisible();
    await expect(page.locator('form[data-ready="true"]')).toBeVisible();
    await saveNewPassword(page, m, NEW_PASSWORD, "Different789");
    await expect(page.getByText(m.validation.password.mismatch)).toBeVisible();
    await saveNewPassword(page, m, NEW_PASSWORD);
    await page.waitForURL(new RegExp(`${prefix}/sign-in\\?notice=passwordSaved$`), SLOW);
    await expect(page.getByText(m.auth.passwordSaved)).toBeVisible();

    // Not signed in by the reset; the old password stops, the new one works.
    expect(await signInResult(account.email, old)).toBe("invalid_credentials");
    expect(await signInResult(account.email, NEW_PASSWORD)).toBe("ok");

    // The "changed" email arrives, with no password in it.
    const changed = await waitForMessage(request, account.email, { after: startedMobile });
    expect(changed.subject).toBe(m.email.changed.subject);
    expect(changed.text).not.toContain(NEW_PASSWORD);

    // The link cannot be used twice.
    await page.goto(secondLink);
    await expect(page.getByTestId("link-invalid")).toBeVisible();
  });
}

test("flow 9: the answer is the same for an unknown address, and no email is sent", async ({ page, request }) => {
  const ghost = `e2e-ghost-${Date.now()}@example.test`;
  await askForLink(page, en, "/en", ghost);
  await page.waitForTimeout(1500);
  const response = await request.get(`/api/dev/mailbox?to=${encodeURIComponent(ghost)}`);
  expect(response.status()).toBe(404);
});

test("flow 9: a reset for an account that was never confirmed confirms it", async ({ page, request }) => {
  const account = await createTestAccount("client", { confirmed: false });
  expect(await signInResult(account.email, account.password)).toBe("email_not_confirmed");
  const started = new Date().toISOString();
  await askForLink(page, en, "/en", account.email);
  await page.goto(linkIn(await waitForMessage(request, account.email, { after: started })));
  await expect(page.locator('form[data-ready="true"]')).toBeVisible();
  await saveNewPassword(page, en, NEW_PASSWORD);
  await page.waitForURL(/\/en\/sign-in\?notice=passwordSaved$/, SLOW);
  expect(await signInResult(account.email, NEW_PASSWORD)).toBe("ok");
});

test("flow 9: a password typed in Arabic-Indic digits at reset works with Western digits at sign-in", async ({ page, request }) => {
  const account = await createTestAccount("client");
  const started = new Date().toISOString();
  await askForLink(page, en, "/en", account.email);
  await page.goto(linkIn(await waitForMessage(request, account.email, { after: started })));
  await expect(page.locator('form[data-ready="true"]')).toBeVisible();
  const typedPassword = `Newpass${arabicDigits("456")}`;
  await saveNewPassword(page, en, typedPassword);
  await page.waitForURL(/\/en\/sign-in\?notice=passwordSaved$/, SLOW);
  expect(await signInResult(account.email, "Newpass456")).toBe("ok");
});

test("flow 9: an expired or unknown link shows the no-longer-valid state with a field that gets the neutral answer", async ({ page }) => {
  await page.goto("/en/reset-password?token=not-a-real-token");
  await expect(page.getByRole("heading", { name: en.auth.linkInvalidPage.title })).toBeVisible();
  await expect(page.locator('form[data-ready="true"]')).toBeVisible();
  await page.getByLabel(en.auth.fields.identifier, { exact: true }).fill(`e2e-ghost-${Date.now()}@example.test`);
  await page.getByRole("button", { name: en.auth.linkInvalidPage.submit, exact: true }).click();
  await expect(page.getByText(en.auth.resetSent)).toBeVisible(SLOW);
});

test("flow 9: the reset page is not indexed and does not send the address on", async ({ request }) => {
  const response = await request.get("/en/reset-password?token=anything");
  expect(response.headers()["referrer-policy"]).toBe("no-referrer");
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(await response.text()).toContain("noindex");
});

test.describe("sessions and a signed-in visitor (flow 10)", () => {
  test.skip(!publishableKeyAvailable(), PUBLISHABLE_SKIP);

  test("other sessions end when the password is reset", async ({ page, context, request }) => {
    const account = await createTestAccount("client");
    await signInContext(context, account, BASE);
    expect((await sessionRows(account.id)).revoked).toBe(0);

    // The reset is asked for from another device (a signed-out browser); forgot-password redirects a signed-in visitor.
    const started = new Date().toISOString();
    const device = await context.browser()!.newContext({ baseURL: BASE });
    await askForLink(await device.newPage(), en, "/en", account.email);
    await device.close();
    const link = linkIn(await waitForMessage(request, account.email, { after: started }));
    const other = await context.newPage();
    await other.goto(link);
    await expect(other.locator('form[data-ready="true"]')).toBeVisible();
    await saveNewPassword(other, en, NEW_PASSWORD);
    await other.waitForURL(/\/en\/sign-in\?notice=passwordSaved$|\/en\/client\/next-session$/, SLOW);

    const rows = await sessionRows(account.id);
    expect(rows.total).toBeGreaterThan(0);
    expect(rows.revoked).toBe(rows.total);
    // The old browser session no longer opens the area.
    await page.goto("/en/client/next-session");
    await expect(page).toHaveURL(/\/en\/sign-in/, SLOW);
  });

  test("a reset while signed in as a different account leaves that session untouched", async ({ page, context, baseURL, request }) => {
    const a = await createTestAccount("client");
    const b = await createTestAccount("client");
    await signInContext(context, b, baseURL ?? BASE);
    const before = (await context.cookies()).filter((c) => c.name.startsWith("sb-")).map((c) => `${c.name}=${c.value}`).sort();
    expect(before.length).toBeGreaterThan(0);

    // The reset pages are never redirected for a signed-in visitor, but forgot-password is.
    await page.goto("/en/forgot-password");
    await expect(page).toHaveURL(/\/en\/client\/next-session$/);

    const started = new Date().toISOString();
    const anonymous = await context.browser()!.newContext({ baseURL: baseURL ?? BASE });
    const anonymousPage = await anonymous.newPage();
    await askForLink(anonymousPage, en, "/en", a.email);
    await anonymous.close();
    const link = linkIn(await waitForMessage(request, a.email, { after: started }));

    await page.goto(link);
    await expect(page.getByRole("heading", { name: en.auth.reset.title })).toBeVisible(); // not redirected
    await expect(page.locator('form[data-ready="true"]')).toBeVisible();
    await saveNewPassword(page, en, NEW_PASSWORD);
    await page.waitForURL(/\/en\/sign-in\?notice=passwordSaved$|\/en\/client\/next-session$/, SLOW);

    expect(await signInResult(a.email, NEW_PASSWORD)).toBe("ok");
    const after = (await context.cookies()).filter((c) => c.name.startsWith("sb-")).map((c) => `${c.name}=${c.value}`).sort();
    expect(after).toEqual(before); // B's session is untouched
    expect((await sessionRows(b.id)).revoked).toBe(0);
  });
});
