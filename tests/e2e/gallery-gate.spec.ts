import { expect, test } from "@playwright/test";
import { PROD_URL } from "./helpers";

// Runs against the production-mode server on port 3100 (see playwright.config.ts).
test.describe("gallery gate in a production build", () => {
  for (const path of ["/gallery", "/en/gallery"]) {
    test(`${path} is not found`, async ({ request }) => {
      const res = await request.get(`${PROD_URL}${path}`);
      expect(res.status()).toBe(404);
    });
  }

  // The development mailbox shows emails with their links, so it exists only where the gallery exists (T047).
  for (const path of ["/dev/mailbox", "/en/dev/mailbox", "/api/dev/mailbox?to=a%40example.test"]) {
    test(`${path} is not found`, async ({ request }) => {
      const res = await request.get(`${PROD_URL}${path}`);
      expect(res.status()).toBe(404);
    });
  }

  test("robots.txt disallows everything while the site is not launched", async ({ request }) => {
    const res = await request.get(`${PROD_URL}/robots.txt`);
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).toMatch(/User-Agent: \*/i);
    expect(body).toMatch(/Disallow: \//);
    expect(body).not.toMatch(/Allow: \//);
  });
});
