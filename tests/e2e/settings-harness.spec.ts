import { test, expect } from "@playwright/test";
import { connectTestDatabase } from "../../src/lib/db/test-target";
import { reservationFixture, syntheticEditorActor } from "../unit/booking/fixtures";
import type { BookingHarness } from "../unit/booking/harness";

test("006 Stage 1A runs synthetic approval fixtures in the isolated app and schemas", async ({ page, baseURL }) => {
  expect(baseURL).toBe("http://localhost:3005");
  expect(process.env.EMAIL_TRANSPORT).toBe("dev-file");
  const sql = await connectTestDatabase(process.env);
  try {
    const h = { sql } as BookingHarness;
    const owner = await reservationFixture(h, { verified: true });
    const other = await reservationFixture(h);
    expect(owner.professionalId).not.toBe(other.professionalId);
    for (const role of ["client", "applicant", "rejected", "admin"] as const) {
      const actor = await syntheticEditorActor(h, role);
      const rows = await sql`select account_id from professional_accounts where account_id=${actor.id}`;
      expect(rows).toHaveLength(0);
    }
    const evidence = await sql`select v.licence_number, d.licence_check from professional_accounts p
      join review_decisions d on d.id=p.approval_decision_id
      join application_versions v on v.application_id=d.application_id and v.version_no=d.version_no
      where p.account_id=${owner.professionalId}`;
    expect(evidence[0]).toMatchObject({ licence_number: "PSY-12345", licence_check: true });
    expect(await sql`select id from bookings`).toHaveLength(0);
  } finally {
    await sql.end({ timeout: 5 });
  }
  await page.goto("/en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});
