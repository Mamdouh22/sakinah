import AxeBuilder from "@axe-core/playwright";
import { test, type Page } from "@playwright/test";
import { authEnvIsComplete, authSkipReason, clearApplyLimits, clearSignInLimits, createTestAccount, seedApplication, type TestAccount } from "./support/accounts";
import { seedAppSession } from "./support/accounts";
import { sessionCookiesWithId, type BrowserCookie } from "./support/session";
import { LANGS, SLOW, expect } from "./support/sign-in-ui";
import { VIEWPORTS, hasHorizontalOverflow } from "./helpers";

/**
 * US7, FR-035, SC-013: every screen of this slice at 360, 768 and 1280, in Arabic (`/`) and English (`/en`). Each screen is held
 * to: no sideways scroll, nothing clipped, `lang` and `dir` of the language, every field labelled, a visible focus ring on
 * the first control reached by the keyboard, every control at least 44px, and axe with no serious or critical finding. The
 * file field also announces a file's name and an error (US7 scenario 3). Chromium only.
 * It signs in as client, applicant, rejected, admin and professional, so it is in MULTI_ROLE_SPECS (playwright.config.ts).
 * Needs a complete .env.local and the private bucket `application-documents` (skips with a message otherwise).
 */
test.skip(!authEnvIsComplete(), authSkipReason());
// Not serial: every test builds its own contexts, so one failing width must not hide the others.
test.describe.configure({ timeout: 300_000 });

const BASE = "http://localhost:3000";
const DIRECTION = { ar: "rtl", en: "ltr" } as const;

type Lang = (typeof LANGS)[number];
type Setup = { client: TestAccount; underReview: TestAccount; needsInfo: TestAccount; rejected: TestAccount; admin: TestAccount; professional: TestAccount; reviewId: string };
let setup: Setup;

test.beforeAll(async () => {
  await clearApplyLimits();
  await clearSignInLimits();
  const [client, underReview, needsInfo, rejected, admin, professional] = await Promise.all([
    createTestAccount("client", { fullName: "Mona Ali" }),
    createTestAccount("applicant", { fullName: "Mona Ali" }),
    createTestAccount("applicant", { fullName: "Mona Ali" }),
    createTestAccount("rejected", { fullName: "Mona Ali" }),
    createTestAccount("admin", { fullName: "Review Admin" }),
    createTestAccount("professional", { fullName: "Mona Ali" }),
  ]);
  const seeded = await seedApplication(underReview, { status: "under_review", certificates: 2 });
  await seedApplication(needsInfo, { status: "needs_info", message: "Please add a clearer scan of the licence.", certificates: 1 });
  await seedApplication(rejected, { status: "rejected", message: "The identity document could not be read.", certificates: 1 });
  setup = { client, underReview, needsInfo, rejected, admin, professional, reviewId: seeded.applicationId };
});

/** One sign-in per account for the whole file (a session per screen would trip the sign-in limits of the project). */
const cookieJar = new Map<string, BrowserCookie[]>();
async function cookiesFor(account: TestAccount): Promise<BrowserCookie[]> {
  let cookies = cookieJar.get(account.id);
  if (!cookies) {
    // The project sometimes drops a sign-in request (slice 002 backlog B-01): ask again a few times before giving up.
    let login = await sessionCookiesWithId(account.email, account.password, BASE).catch(() => null);
    for (let attempt = 1; !login && attempt < 4; attempt++) {
      await new Promise((done) => setTimeout(done, 2000 * attempt));
      login = await sessionCookiesWithId(account.email, account.password, BASE).catch(() => null);
    }
    if (!login?.sessionId) throw new Error("The test session has no session id.");
    await seedAppSession(login.sessionId, account.id);
    cookies = login.cookies;
    cookieJar.set(account.id, cookies);
  }
  return cookies;
}

type Screen = { name: string; path: string; account: TestAccount | null; ready: (page: Page) => Promise<void> };
const screens = (): Screen[] => [
  { name: "apply form", path: "/apply", account: null, ready: async (page) => void (await expect(page.locator('form[data-ready="true"]')).toBeVisible(SLOW)) },
  { name: "client cannot apply", path: "/apply", account: setup.client, ready: async (page) => void (await expect(page.getByRole("link").first()).toBeVisible(SLOW)) },
  { name: "application under review", path: "/application", account: setup.underReview, ready: async (page) => void (await expect(page.getByTestId("application-heading")).toBeVisible(SLOW)) },
  { name: "application needs more information", path: "/application", account: setup.needsInfo, ready: async (page) => void (await expect(page.getByTestId("application-heading")).toBeVisible(SLOW)) },
  { name: "application rejected", path: "/application", account: setup.rejected, ready: async (page) => void (await expect(page.getByTestId("application-heading")).toBeVisible(SLOW)) },
  { name: "admin applications list", path: "/admin/applications", account: setup.admin, ready: async (page) => void (await expect(page.getByRole("heading", { level: 1 })).toBeVisible(SLOW)) },
  { name: "admin review screen", path: `/admin/applications/${setup.reviewId}`, account: setup.admin, ready: async (page) => void (await expect(page.getByTestId("review-name")).toBeVisible(SLOW)) },
  { name: "professional workspace landing", path: "/pro/calendar", account: setup.professional, ready: async (page) => void (await expect(page.getByTestId("person-name")).toBeVisible(SLOW)) },
];

/** The checks of one screen. Returns readable findings; the caller asserts the list is empty. */
async function audit(page: Page, lang: Lang): Promise<string[]> {
  const out: string[] = [];
  await page.waitForLoadState("networkidle").catch(() => {});
  if (await hasHorizontalOverflow(page)) out.push("horizontal scroll");

  const root = await page.evaluate(() => ({ lang: document.documentElement.lang, dir: document.documentElement.dir }));
  if (root.lang !== lang.code) out.push(`html lang is "${root.lang}"`);
  if (root.dir !== DIRECTION[lang.code]) out.push(`html dir is "${root.dir}"`);

  const dom = await page.evaluate(() => {
    const small: string[] = [];
    const unlabelled: string[] = [];
    const clipped: string[] = [];
    let controls = 0;
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && !el.closest("[hidden]");
    };
    const name = (el: Element) => `${el.tagName.toLowerCase()}${el.getAttribute("name") ? `[name=${el.getAttribute("name")}]` : ""}${el.getAttribute("data-testid") ? `[${el.getAttribute("data-testid")}]` : ""}`;
    // The visually hidden pattern (sr-only, also under a breakpoint, or a skip link until it is focused): 1px, clipped, out of the way.
    const hiddenVisually = (el: Element) => {
      for (let node: Element | null = el; node; node = node.parentElement) {
        const cs = getComputedStyle(node);
        if (cs.position !== "absolute") continue;
        const clippedAway = /rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)/.test(cs.clip) || cs.clipPath.startsWith("inset(50%");
        if (clippedAway || (parseFloat(cs.width) <= 1 && parseFloat(cs.height) <= 1)) return true;
      }
      return false;
    };
    const isBox = (el: HTMLInputElement) => el.type === "checkbox" || el.type === "radio";

    for (const el of document.querySelectorAll<HTMLElement>("button, a[href], input:not([type=hidden]), select, textarea, [role=button]")) {
      const input = el instanceof HTMLInputElement ? el : null;
      // A checkbox, radio or file input is drawn by the label around it: the tappable area is that label.
      const target = input && (isBox(input) || input.type === "file") ? (input.closest("label") ?? input) : el;
      if (hiddenVisually(target) || (!visible(target) && !(input && isBox(input)))) continue;
      const r = target.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      controls++;
      if (r.width < 43.5 || r.height < 43.5) small.push(`${name(el)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }

    for (const el of document.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input:not([type=hidden]), select, textarea")) {
      const hasName = (el.labels && el.labels.length > 0) || el.getAttribute("aria-label") || el.getAttribute("aria-labelledby");
      if (!hasName && (visible(el) || (el instanceof HTMLInputElement && isBox(el)))) unlabelled.push(name(el));
    }

    // Text cut off by its own box: an element that hides overflow but is wider inside than outside.
    for (const el of document.querySelectorAll<HTMLElement>("h1, h2, h3, p, span, a, button, label, dt, dd, li, td, th")) {
      if (!visible(el) || hiddenVisually(el)) continue;
      const cs = getComputedStyle(el);
      if ((cs.overflowX === "hidden" || cs.textOverflow === "ellipsis") && el.scrollWidth > el.clientWidth + 1 && !el.hasAttribute("title")) clipped.push(`${name(el)} ${el.scrollWidth}>${el.clientWidth}`);
      const r = el.getBoundingClientRect();
      if (r.right > document.documentElement.clientWidth + 1 || r.left < -1) {
        if (!el.closest('[class*="overflow-x"], [class*="overflow-auto"], [class*="overflow-scroll"]')) clipped.push(`${name(el)} sticks out (${Math.round(r.left)}..${Math.round(r.right)})`);
      }
    }
    return { small, unlabelled, clipped, controls };
  });
  if (dom.controls < 1) out.push("no control was measured");
  if (dom.small.length) out.push(`targets under 44px: ${dom.small.join(", ")}`);
  if (dom.unlabelled.length) out.push(`fields without a label: ${dom.unlabelled.join(", ")}`);
  if (dom.clipped.length) out.push(`clipped or outside the page: ${dom.clipped.join(", ")}`);

  // Visible focus: the first control reached with the Tab key (after the skip link, if any) shows a ring.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  let ring: { tag: string; shown: boolean } | null = null;
  for (let i = 0; i < 3 && !ring?.shown; i++) {
    await page.keyboard.press("Tab");
    ring = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const cs = getComputedStyle(el);
      const next = el.nextElementSibling ? getComputedStyle(el.nextElementSibling) : null;
      const outline = cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0;
      const shadow = cs.boxShadow !== "none";
      // A visually hidden checkbox shows its ring on the box drawn next to it.
      const sibling = !!next && (next.outlineStyle !== "none" || next.boxShadow !== "none");
      return { tag: el.tagName.toLowerCase(), shown: outline || shadow || sibling };
    });
  }
  if (!ring) out.push("the Tab key reached no control");
  else if (!ring.shown) out.push(`no visible focus ring on the first focused ${ring.tag}`);

  const axe = await new AxeBuilder({ page }).analyze();
  for (const v of axe.violations.filter((x) => x.impact === "serious" || x.impact === "critical")) out.push(`axe ${v.impact} ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
  return out;
}

for (const lang of LANGS) {
  for (const vp of VIEWPORTS) {
    test(`every screen of the slice at ${vp.name} in ${lang.code}`, async ({ browser }) => {
      const findings: string[] = [];
      for (const screen of screens()) {
        const context = await browser.newContext({ baseURL: BASE, viewport: { width: vp.width, height: vp.height } });
        try {
          if (screen.account) await context.addCookies(await cookiesFor(screen.account));
          const page = await context.newPage();
          await page.goto(`${lang.prefix}${screen.path}`);
          await screen.ready(page);
          findings.push(...(await audit(page, lang)).map((f) => `${screen.name} @${vp.name} ${lang.code}: ${f}`));
        } finally {
          await context.close();
        }
      }
      expect(findings).toEqual([]);
    });
  }

  test(`the file field announces a file's name, its size and its error (${lang.code})`, async ({ browser }) => {
    const context = await browser.newContext({ baseURL: BASE, viewport: { width: 360, height: 800 } });
    try {
      const page = await context.newPage();
      await page.goto(`${lang.prefix}/apply`);
      await expect(page.locator('form[data-ready="true"]')).toBeVisible(SLOW);
      const field = page.getByTestId("documents-field");
      // The rows sit in a polite live region, so a screen reader announces each one as it appears or changes.
      await expect(field.locator("ul[aria-live='polite']").first()).toBeAttached();

      await page.locator('input[type="file"][data-kind="identity"]').setInputFiles({ name: "scan-front.jpg", mimeType: "image/jpeg", buffer: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2048, 5)]) });
      const row = field.locator("li").first();
      await expect(row).toHaveAttribute("data-state", "ready", SLOW);
      await expect(row).toContainText("scan-front.jpg");
      await expect(row).toContainText(/KB|ك\.?ب|كيلو/i);

      await page.locator('input[type="file"][data-kind="certificate"]').setInputFiles({ name: "too-big.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(4_194_305, 1) });
      const bad = field.locator("li[data-state='error']");
      await expect(bad).toHaveCount(1, SLOW);
      await expect(bad.getByRole("alert")).toBeVisible();
      await expect(bad.getByRole("alert")).not.toBeEmpty();
    } finally {
      await context.close();
    }
  });
}
