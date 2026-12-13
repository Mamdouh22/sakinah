import { test } from "@playwright/test";
import { authEnvIsComplete, authSkipReason, clearSignUpLimits, createTestAccount, profileRoleByEmail, randomMobile, randomPassword, randomTestEmail } from "./support/accounts";
import { LANGS, SLOW, expect, signInViaScreen, typed } from "./support/sign-in-ui";

/**
 * Quickstart flow 5 (US2, US5): each role lands in its own area and is sent back from the others, and a signed-out
 * visitor is sent to sign-in with `next`. The professional and admin accounts come from the test helper (public screens
 * cannot create them). Chromium only. Needs a complete .env.local. This file only signs in successfully, so it can run
 * beside the sign-in file, whose tests count failures.
 */
test.skip(!authEnvIsComplete(), authSkipReason());
// Each test signs in through the screen and loads many pages against the live project (about 1.5 s each), so the 60 s default is too short.
test.describe.configure({ timeout: 240_000 });

const BASE = "http://localhost:3000";

type OriginalRole = "client" | "professional" | "admin";
const LANDING: Record<OriginalRole, string> = { client: "/client/next-session", professional: "/pro/calendar", admin: "/admin" };
// A page of each area, used to try every role against every area (the guard sits on every page, not only on the landing).
const AREA_PAGES: Record<OriginalRole, string[]> = {
  client: ["/client/next-session", "/client/history"],
  professional: ["/pro/calendar", "/pro/bookings"],
  admin: ["/admin"],
};
const ROLES: OriginalRole[] = ["client", "professional", "admin"];

for (const { code, prefix, m } of LANGS) {
  test(`flow 5: each role lands in its own area and is sent back from the others (${code})`, async ({ browser }) => {
    for (const role of ROLES) {
      const account = await createTestAccount(role, { fullName: "Mona Ali" });
      const context = await browser.newContext({ baseURL: BASE });
      const page = await context.newPage();
      await signInViaScreen(page, m, prefix, account.email, account.password);
      await expect(page).toHaveURL(new RegExp(`${prefix}${LANDING[role]}$`), SLOW);

      // Name and area name on the landing page.
      await expect(page.locator("#main").getByTestId("person-name")).toHaveText("Mona Ali");
      await expect(page.getByTestId("area-name")).toHaveText(role === "client" ? m.areas.client : role === "professional" ? m.areas.pro : m.areas.admin);

      // Every other area is closed: the person is sent to their own landing path, with no error page.
      for (const other of ROLES.filter((r) => r !== role)) {
        for (const path of AREA_PAGES[other]) {
          await page.goto(`${prefix}${path}`);
          await expect(page, `${role} opening ${path}`).toHaveURL(new RegExp(`${prefix}${LANDING[role]}$`));
        }
      }
      // And their own area's other pages are open.
      for (const path of AREA_PAGES[role]) {
        await page.goto(`${prefix}${path}`);
        await expect(page).toHaveURL(new RegExp(`${prefix}${path}$`));
      }
      await context.close();
    }
  });
}

test("a signed-out visitor is sent to sign-in with the page they wanted, and back after signing in", async ({ browser }) => {
  const pro = await createTestAccount("professional");
  const context = await browser.newContext({ baseURL: BASE });
  const page = await context.newPage();

  // Arabic first: once an English page has been opened, the browser remembers English and "/" means "/en" (language memory).
  await page.goto("/client/history");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fclient%2Fhistory$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fadmin$/);
  await page.goto("/en/pro/bookings");
  await expect(page).toHaveURL(/\/en\/sign-in\?next=%2Fen%2Fpro%2Fbookings$/);

  // Signing in from there returns to the wanted page, because it belongs to the person's own area.
  await page.goto("/en/pro/bookings");
  await expect(page).toHaveURL(/\/en\/sign-in\?next=/);
  await expect(page.locator('form[data-ready="true"]')).toBeVisible();
  await page.getByLabel("Email or mobile number", { exact: true }).fill(pro.email);
  await page.getByLabel("Password", { exact: true }).fill(pro.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/en\/pro\/bookings$/, SLOW);
  await context.close();
});

test("a next path outside the person's own area or off the site is ignored", async ({ browser }) => {
  const account = await createTestAccount("client");
  for (const next of ["/admin", "/pro/calendar", "//evil.example/client/history", "https://evil.example/client", "/client/../admin", "\\\\evil.example"]) {
    const context = await browser.newContext({ baseURL: BASE });
    const page = await context.newPage();
    await signInViaScreen(page, LANGS[0].m, "", account.email, account.password, { query: `?next=${encodeURIComponent(next)}` });
    await expect(page, next).toHaveURL(/\/client\/next-session$/, SLOW);
    await context.close();
  }
});

test("the admin area is a minimal shell, not indexed, and area pages are never cached", async ({ browser }) => {
  const admin = await createTestAccount("admin", { fullName: "Team Member" });
  const context = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await signInViaScreen(page, LANGS[1].m, "/en", admin.email, admin.password);
  await expect(page).toHaveURL(/\/en\/admin$/, SLOW);

  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  // Header with the name and a sign-out control; no sidebar, no bottom bar.
  await expect(page.getByTestId("person-name").first()).toHaveText("Team Member");
  await expect(page.getByTestId("sign-out")).toBeVisible();
  await expect(page.locator('[data-shell="sidebar"]')).toHaveCount(0);
  await expect(page.locator('[data-shell="bottom-bar"]')).toHaveCount(0);

  const adminResponse = await page.goto("/en/admin");
  expect(adminResponse?.headers()["cache-control"]).toContain("no-store");
  await context.close();

  const client = await createTestAccount("client");
  const clientContext = await browser.newContext({ baseURL: BASE });
  const clientPage = await clientContext.newPage();
  await signInViaScreen(clientPage, LANGS[1].m, "/en", client.email, client.password);
  await expect(clientPage).toHaveURL(/\/en\/client\/next-session$/, SLOW);
  const response = await clientPage.goto("/en/client/history");
  expect(response?.headers()["cache-control"]).toContain("no-store");
  await clientContext.close();
});

test("a client is sent away from the admin area without being told it exists", async ({ browser }) => {
  const client = await createTestAccount("client");
  const context = await browser.newContext({ baseURL: BASE });
  const page = await context.newPage();
  await signInViaScreen(page, LANGS[0].m, "", client.email, client.password);
  await expect(page).toHaveURL(/\/client\/next-session$/, SLOW);
  const response = await page.goto("/admin");
  expect(response?.status()).toBe(200); // the landing page of the client, not a 403 or 404 page that names the other area
  await expect(page).toHaveURL(/\/client\/next-session$/);
  await context.close();
});

test("a professional who is not yet approved still lands in the professional area and is refused in the other two (US5 scenario 4)", async ({ browser }) => {
  // There is no approval step in this slice (the next slice adds it), so a professional made by the helper is, by definition, not yet approved.
  const pro = await createTestAccount("professional", { fullName: "Hana Samir" });
  const context = await browser.newContext({ baseURL: BASE });
  const page = await context.newPage();
  await signInViaScreen(page, LANGS[0].m, "", pro.email, pro.password);
  await expect(page).toHaveURL(/\/pro\/calendar$/, SLOW);
  await expect(page.locator("#main").getByTestId("person-name")).toHaveText("Hana Samir");
  await expect(page.getByTestId("area-name")).toHaveText(LANGS[0].m.areas.pro);
  for (const path of ["/client/next-session", "/client/history", "/admin"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page, `professional opening ${path}`).toHaveURL(/\/pro\/calendar$/);
  }
  await context.close();
});

for (const { code, prefix, m } of LANGS) {
  test(`public sign-up makes a client whatever role fields are added to the form (${code})`, async ({ page }) => {
    await clearSignUpLimits();
    const email = randomTestEmail("client");
    const password = randomPassword();
    await page.goto(`${prefix}/sign-up`);
    await expect(page.locator('form[data-ready="true"]')).toBeVisible();
    const f = m.auth.fields;
    await page.getByLabel(f.fullName, { exact: true }).fill("Mona Ali");
    await page.getByLabel(f.email, { exact: true }).fill(email);
    await page.getByLabel(f.mobile, { exact: true }).fill(typed(randomMobile()));
    await page.getByLabel(f.password, { exact: true }).fill(password);
    await page.getByLabel(f.passwordConfirm, { exact: true }).fill(password);
    await page.locator('input[name="acceptTerms"] + span').click();
    // A person (or a script) adds fields the form never had. The server must ignore every one of them.
    await page.locator("form").evaluate((form) => {
      for (const [name, value] of [["role", "admin"], ["isAdmin", "true"], ["account_role", "professional"]]) {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = name;
        input.value = value;
        form.appendChild(input);
      }
    });
    await page.getByRole("button", { name: m.auth.signUp.submit, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${prefix}/sign-up/check-email$`), SLOW);
    expect(await profileRoleByEmail(email)).toBe("client");
  });
}

// Slice 003 amendment (A-10): the two new statuses. A profile row of each is written directly by the helper.
for (const status of ["applicant", "rejected"] as const) {
  for (const { code, prefix, m } of LANGS) {
    test(`an ${status} account lands on /application and is refused everywhere else (${code})`, async ({ browser }) => {
      const account = await createTestAccount(status, { fullName: "Mona Ali", language: code });
      const context = await browser.newContext({ baseURL: BASE });
      const page = await context.newPage();
      await signInViaScreen(page, m, prefix, account.email, account.password);
      await expect(page).toHaveURL(new RegExp(`${prefix}/application$`), SLOW);
      await expect(page.locator("#main").getByTestId("application-heading")).toHaveText(m.application.heading);
      await expect(page.locator("#main").getByText(m.application.body)).toBeVisible();
      await expect(page.locator("header").getByTestId("person-name")).toHaveText("Mona Ali");
      await expect(page.getByTestId("sign-out")).toBeVisible();
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

      // Every other area sends the person back to /application, with no error page.
      for (const path of ["/pro/calendar", "/pro/bookings", "/client/history", "/client/next-session", "/admin"]) {
        const response = await page.goto(`${prefix}${path}`);
        expect(response?.status(), path).toBe(200);
        await expect(page, `${status} opening ${path}`).toHaveURL(new RegExp(`${prefix}/application$`));
      }

      // The page is never cached.
      const response = await page.goto(`${prefix}/application`);
      expect(response?.headers()["cache-control"]).toContain("no-store");
      await context.close();
    });
  }
}

test("a signed-out visitor to /application is sent to sign-in with next, and back after signing in as an applicant", async ({ browser }) => {
  const applicant = await createTestAccount("applicant", { fullName: "Mona Ali" });
  const context = await browser.newContext({ baseURL: BASE });
  const page = await context.newPage();
  await page.goto("/application");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fapplication$/);
  await page.goto("/en/application");
  await expect(page).toHaveURL(/\/en\/sign-in\?next=%2Fen%2Fapplication$/);
  await expect(page.locator('form[data-ready="true"]')).toBeVisible();
  await page.getByLabel("Email or mobile number", { exact: true }).fill(applicant.email);
  await page.getByLabel("Password", { exact: true }).fill(applicant.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/en\/application$/, SLOW);
  await context.close();
});

test("a client, a professional and an admin who open /application land back on their own page", async ({ browser }) => {
  for (const role of ROLES) {
    const account = await createTestAccount(role);
    const context = await browser.newContext({ baseURL: BASE });
    const page = await context.newPage();
    await signInViaScreen(page, LANGS[0].m, "", account.email, account.password);
    await expect(page).toHaveURL(new RegExp(`${LANDING[role]}$`), SLOW);
    await page.goto("/application");
    await expect(page, `${role} opening /application`).toHaveURL(new RegExp(`${LANDING[role]}$`));
    await context.close();
  }
});
