import { test } from "@playwright/test";
import {
  ageSessions,
  authEnvIsComplete,
  authSkipReason,
  clearSignInLimits,
  createTestAccount,
  randomMobile,
  randomPassword,
  randomTestEmail,
  sessionRows,
} from "./support/accounts";
import { linkIn, waitForMessage } from "./support/mailbox";
import { signInContextAs } from "./support/session";
import { LANGS, SLOW, alertBox, arabicDigits, ar, en, expect, fillSignIn, openSignIn, pausedText, signInViaScreen, submitSignIn, typed, type Messages } from "./support/sign-in-ui";
import { hasHorizontalOverflow } from "./helpers";

/**
 * Quickstart flows 4 to 8, 11 and 12 (US2): sign in by email and mobile, neutral failures, the unconfirmed message,
 * the pause, cookie lifetime, and sign-out. Chromium only. Needs a complete .env.local (skips with a message naming the
 * missing variables otherwise). Test accounts are e2e-*@example.test and are removed by the global teardown.
 *
 * Serial: the tests count failed sign-ins from one address, so they must not run side by side with each other.
 */
test.describe.configure({ mode: "serial" });
test.skip(!authEnvIsComplete(), authSkipReason());

test.beforeEach(async () => {
  await clearSignInLimits();
});

const BASE = "http://localhost:3000";
const DAY = 86_400;
const authCookies = <T extends { name: string }>(cookies: T[]) => cookies.filter((c) => c.name.startsWith("sb-"));

test("flow 4: the same account by email, 01…, +20… and Arabic-Indic digits", async ({ browser }) => {
  const account = await createTestAccount("client", { fullName: "Mona Ali" });
  const forms = [account.email.toUpperCase(), typed(account.mobile), account.mobile, arabicDigits(typed(account.mobile))];
  for (const identifier of forms) {
    const context = await browser.newContext({ baseURL: BASE });
    const page = await context.newPage();
    await signInViaScreen(page, ar, "", identifier, account.password);
    await expect(page).toHaveURL(/\/client\/next-session$/, SLOW);
    // The landing page shows who is signed in and in which area (FR-033).
    await expect(page.getByTestId("person-name")).toHaveText("Mona Ali");
    await expect(page.getByTestId("area-name")).toHaveText(ar.areas.client);
    await context.close();
  }
});

for (const { code, prefix, m } of LANGS) {
  test(`flow 4: a password typed with Arabic-Indic digits signs in (${code})`, async ({ page }) => {
    const account = await createTestAccount("client", { password: "Tester12345678" });
    await signInViaScreen(page, m, prefix, account.email, "Tester١٢٣٤٥٦٧٨");
    await expect(page).toHaveURL(new RegExp(`${prefix}/client/next-session$`), SLOW);
  });
}

test("flow 4: a password set with Arabic-Indic digits at sign-up signs in with the Western digits", async ({ page, request }) => {
  const email = randomTestEmail("client");
  const mobile = typed(randomMobile());
  await page.goto("/sign-up");
  await expect(page.locator('form[data-ready="true"]')).toBeVisible();
  await page.getByLabel(ar.auth.fields.fullName, { exact: true }).fill("Mona Ali");
  await page.getByLabel(ar.auth.fields.email, { exact: true }).fill(email);
  await page.getByLabel(ar.auth.fields.mobile, { exact: true }).fill(mobile);
  await page.getByLabel(ar.auth.fields.password, { exact: true }).fill("Abcdefg١٢٣");
  await page.getByLabel(ar.auth.fields.passwordConfirm, { exact: true }).fill("Abcdefg١٢٣");
  await page.locator('input[name="acceptTerms"] + span').click();
  const started = new Date().toISOString();
  await page.getByRole("button", { name: ar.auth.signUp.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/sign-up\/check-email$/, SLOW);
  const link = linkIn(await waitForMessage(request, email, { after: started }));
  await page.goto(link);
  await page.getByTestId("confirm-email-button").click();
  await page.waitForURL(/\/sign-in\?notice=confirmed$/);
  await expect(page.getByText(ar.auth.emailConfirmed)).toBeVisible();

  await fillSignIn(page, ar, mobile, "Abcdefg123"); // the Western-digit form of the same password
  await submitSignIn(page, ar);
  await expect(page).toHaveURL(/\/client\/next-session$/, SLOW);
});

for (const { code, prefix, m } of LANGS) {
  test(`flow 6: wrong password, unknown email and unknown mobile look identical (${code})`, async ({ page }) => {
    const account = await createTestAccount("client");
    await openSignIn(page, prefix);
    const seen: string[] = [];
    for (const identifier of [account.email, randomTestEmail("client"), typed(randomMobile())]) {
      await fillSignIn(page, m, identifier, "Wrong-Password-1");
      await submitSignIn(page, m);
      const alert = alertBox(page);
      await expect(alert).toContainText(m.auth.invalidCredentials, SLOW);
      seen.push((await alert.innerText()).trim());
      // The message names no field: nothing is marked invalid.
      await expect(page.locator('[aria-invalid="true"]')).toHaveCount(0);
      await expect(page).toHaveURL(new RegExp(`${prefix}/sign-in$`));
    }
    expect(new Set(seen).size).toBe(1);
  });
}

for (const { code, prefix, m } of LANGS) {
  test(`flow 7: an unconfirmed account shows the confirm message only after the correct password (${code})`, async ({ page, context }) => {
    const account = await createTestAccount("client", { confirmed: false });
    await openSignIn(page, prefix);

    // Wrong password: the same neutral message as for any account, live against the real project (R-04).
    await fillSignIn(page, m, account.email, "Wrong-Password-1");
    await submitSignIn(page, m);
    await expect(alertBox(page)).toContainText(m.auth.invalidCredentials, SLOW);

    // Correct password: the confirm message with a resend control. Not a failure, so it never pauses.
    await fillSignIn(page, m, account.email, account.password);
    await submitSignIn(page, m);
    const alert = alertBox(page);
    await expect(alert).toContainText(m.auth.emailNotConfirmed, SLOW);
    await expect(alert.getByRole("button", { name: m.auth.resendConfirmation })).toBeVisible();
    expect(authCookies(await context.cookies())).toHaveLength(0);
    expect((await sessionRows(account.id)).total).toBe(0);

    await alert.getByRole("button", { name: m.auth.resendConfirmation }).click();
    // One email per minute: the neutral "sent" answer, or the cooldown.
    await expect(page.getByText(m.auth.confirmationResent).or(page.getByText(m.auth.cooldown))).toBeVisible();

    for (let i = 0; i < 6; i++) {
      await submitSignIn(page, m);
      await expect(alertBox(page).filter({ hasText: m.auth.emailNotConfirmed })).toBeVisible(SLOW);
    }
    await expect(page.getByText(pausedText(m, 15))).toHaveCount(0);
  });
}

for (const { code, prefix, m } of LANGS) {
  test(`flow 8: the 5th failure pauses, a correct password does not bypass it, the pause ends after 15 minutes (${code})`, async ({ page, request }) => {
    const account = await createTestAccount("client");
    const ghost = randomTestEmail("client"); // never created
    const paused = pausedText(m, 15);
    try {
      await openSignIn(page, prefix);
      for (let i = 1; i <= 5; i++) {
        await fillSignIn(page, m, account.email, "Wrong-Password-1");
        await submitSignIn(page, m);
        if (i < 5) await expect(alertBox(page)).toContainText(m.auth.invalidCredentials, SLOW);
      }
      await expect(alertBox(page)).toContainText(paused, SLOW);
      await expect(alertBox(page).getByRole("link", { name: m.auth.actions.resetPassword })).toHaveAttribute("href", new RegExp(`${prefix}/forgot-password$`));

      // The correct password during the pause: the same message, and no session.
      await fillSignIn(page, m, account.email, account.password);
      await submitSignIn(page, m);
      await expect(alertBox(page)).toContainText(paused, SLOW);
      await expect(page).toHaveURL(new RegExp(`${prefix}/sign-in$`));
      expect((await sessionRows(account.id)).total).toBe(0);

      // An identifier with no account pauses the same way, with the same message.
      for (let i = 1; i <= 5; i++) {
        await fillSignIn(page, m, ghost, "Wrong-Password-1");
        await submitSignIn(page, m);
        if (i < 5) await expect(alertBox(page)).toContainText(m.auth.invalidCredentials, SLOW);
      }
      await expect(alertBox(page)).toContainText(paused, SLOW);

      // Move the test clock forward 15 minutes (development server only): the pause is over.
      const moved = await request.post("/api/dev/clock", { data: { advanceMinutes: 15 } });
      expect(moved.ok()).toBe(true);
      await fillSignIn(page, m, account.email, account.password);
      await submitSignIn(page, m);
      await expect(page).toHaveURL(new RegExp(`${prefix}/client/next-session$`), SLOW);
    } finally {
      await request.post("/api/dev/clock", { data: { reset: true } });
    }
  });
}

test("flow 11: unticked, the session cookies have no expiry; ticked, they last 30 days; an admin never gets 30 days", async ({ browser }) => {
  const client = await createTestAccount("client");
  const admin = await createTestAccount("admin", { fullName: "Team Member" });

  const cases = [
    { name: "unticked", account: client, keep: false, mode: "session", url: /\/client\/next-session$/ },
    { name: "ticked", account: client, keep: true, mode: "keep", url: /\/client\/next-session$/ },
    { name: "admin ticked", account: admin, keep: true, mode: "session", url: /\/admin$/ },
  ] as const;

  for (const c of cases) {
    const context = await browser.newContext({ baseURL: BASE });
    const page = await context.newPage();
    await signInViaScreen(page, en, "/en", c.account.email, c.account.password, { keep: c.keep });
    await expect(page).toHaveURL(c.url, SLOW);

    const cookies = await context.cookies();
    const session = authCookies(cookies);
    const marker = cookies.find((k) => k.name === "sk_mode");
    expect(session.length, c.name).toBeGreaterThan(0);
    expect(marker?.value, c.name).toBe(c.mode);
    for (const k of [...session, marker!]) {
      expect(k.httpOnly, `${c.name} ${k.name}`).toBe(true);
      if (c.mode === "session") {
        expect(k.expires, `${c.name} ${k.name} has no expiry`).toBe(-1);
      } else {
        const days = (k.expires - Date.now() / 1000) / DAY;
        expect(days, `${c.name} ${k.name} lasts 30 days`).toBeGreaterThan(29.9);
        expect(days, `${c.name} ${k.name} lasts 30 days`).toBeLessThan(30.1);
      }
    }
    await context.close();
  }

  // What the server remembers: the tick box for the client, never for the admin.
  expect((await sessionRows(client.id)).keepSignedIn.sort()).toEqual([false, true]);
  expect((await sessionRows(admin.id)).keepSignedIn).toEqual([false]);
});

test("flow 11: a refreshed token keeps the lifetime chosen at sign-in", async ({ browser }) => {
  const account = await createTestAccount("client");
  const context = await browser.newContext({ baseURL: BASE });
  const page = await context.newPage();
  await signInViaScreen(page, en, "/en", account.email, account.password, { keep: false });
  await expect(page).toHaveURL(/\/en\/client\/next-session$/, SLOW);
  // Several page loads go through the proxy, which refreshes the cookies when they are due.
  for (const path of ["/en/client/history", "/en/client/favorites", "/en/client/next-session"]) {
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`${path}$`));
  }
  for (const k of authCookies(await context.cookies())) expect(k.expires, k.name).toBe(-1);
  await context.close();
});

for (const { code, prefix, m } of LANGS) {
  test(`flow 12: sign out closes the area, the back button does not reopen it, old cookies are dead (${code})`, async ({ browser }) => {
    const account = await createTestAccount("client");
    const context = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    await signInViaScreen(page, m, prefix, account.email, account.password);
    await expect(page).toHaveURL(new RegExp(`${prefix}/client/next-session$`), SLOW);
    const before = await context.cookies();
    expect(authCookies(before).length).toBeGreaterThan(0);

    await page.getByTestId("sign-out").first().click();
    await expect(page).toHaveURL(new RegExp(`${prefix}/sign-in$`), SLOW);
    expect(authCookies(await context.cookies())).toHaveLength(0);
    expect(await sessionRows(account.id)).toMatchObject({ total: 1, revoked: 1 });

    // The back button asks the server again, and the server says no.
    await page.goBack();
    await expect(page).toHaveURL(/sign-in/);
    await expect(page.getByTestId("sign-in-form")).toBeVisible();
    await expect(page.getByTestId("area-name")).toHaveCount(0);

    // The cookies a browser held before sign-out open nothing.
    await context.addCookies(before);
    await page.goto(`${prefix}/client/history`);
    await expect(page).toHaveURL(/sign-in/);
    await expect(page.getByTestId("area-name")).toHaveCount(0);
    await context.close();
  });
}

test("flow 12: sign out is in the menu on a phone", async ({ browser }) => {
  const account = await createTestAccount("professional");
  const context = await browser.newContext({ baseURL: BASE, viewport: { width: 360, height: 800 } });
  const page = await context.newPage();
  await signInViaScreen(page, en, "/en", account.email, account.password);
  await expect(page).toHaveURL(/\/en\/pro\/calendar$/, SLOW);
  await page.locator('[data-shell="menu-button"]').click();
  await page.getByRole("dialog").getByTestId("sign-out").click();
  await expect(page).toHaveURL(/\/en\/sign-in$/, SLOW);
  await context.close();
});

test("an ended session sends the person to sign in, and back to the page they wanted (FR-018)", async ({ browser }) => {
  const account = await createTestAccount("client");
  const context = await browser.newContext({ baseURL: BASE });
  const page = await context.newPage();
  await signInViaScreen(page, ar, "", account.email, account.password);
  await expect(page).toHaveURL(/\/client\/next-session$/, SLOW);

  await ageSessions(account.id, 13); // 13 hours without activity, an unticked session

  await page.goto("/client/history");
  await expect(page).toHaveURL(/\/sign-in\?notice=sessionExpired&next=%2Fclient%2Fhistory$/, SLOW);
  await expect(page.getByText(ar.auth.sessionExpired)).toBeVisible();
  await expect(page.getByTestId("sign-in-form")).toBeVisible();
  expect(authCookies(await context.cookies())).toHaveLength(0); // what was left of the session is cleared
  expect(await sessionRows(account.id)).toMatchObject({ total: 1, revoked: 1 });

  await fillSignIn(page, ar, account.email, account.password);
  await submitSignIn(page, ar);
  await expect(page).toHaveURL(/\/client\/history$/, SLOW);
  await context.close();
});

test("a signed-in visitor opening sign-in is sent to their own area", async ({ page, context }) => {
  await signInContextAs(context, "professional");
  await page.goto("/sign-in");
  await expect(page).toHaveURL(/\/pro\/calendar$/);
  await page.goto("/en/sign-in");
  await expect(page).toHaveURL(/\/en\/pro\/calendar$/);
});

for (const { code, prefix, m } of LANGS) {
  test(`the sign-in screen has no sideways scroll at 360 and shows its links (${code})`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await openSignIn(page, prefix);
    expect(await hasHorizontalOverflow(page)).toBe(false);
    await expect(page.getByRole("link", { name: m.auth.forgotPassword })).toBeVisible();
    await expect(page.getByRole("link", { name: m.auth.signIn.createAccount })).toHaveAttribute("href", new RegExp(`${prefix}/sign-up$`));
    // The tick box starts unticked.
    await expect(page.locator('input[name="keepSignedIn"]')).not.toBeChecked();
  });
}

test("the notices in the address are limited to a fixed list", async ({ page }) => {
  const shown: [string, string][] = [
    ["confirmed", en.auth.emailConfirmed],
    ["passwordSaved", en.auth.passwordSaved],
    ["sessionExpired", en.auth.sessionExpired],
  ];
  for (const [notice, text] of shown) {
    await openSignIn(page, "/en", `?notice=${notice}`);
    await expect(page.getByText(text)).toBeVisible();
  }
  await openSignIn(page, "/en", "?notice=%3Cb%3Ehello%3C%2Fb%3E");
  await expect(page.getByRole("status")).toHaveCount(0);
  await expect(page.getByText("hello")).toHaveCount(0);
});

test("required fields show their messages and send nothing", async ({ page }) => {
  const m: Messages = en;
  await openSignIn(page, "/en");
  await submitSignIn(page, m);
  await expect(page.getByText(m.validation.required, { exact: true })).toHaveCount(2);
  await expect(page).toHaveURL(/\/en\/sign-in$/);
  await fillSignIn(page, m, "not valid", randomPassword());
  await submitSignIn(page, m);
  await expect(page.getByText(m.validation.loginIdentifier.invalid, { exact: true })).toBeVisible();
});
