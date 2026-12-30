import { test, expect as baseExpect } from "@playwright/test";
import { connectTestDatabase } from "../../src/lib/db/test-target";
import { bookingDb, reservationFixture } from "../unit/booking/fixtures";
import type { BookingHarness } from "../unit/booking/harness";
import { createTestAccount, seedAppSession } from "./support/accounts";
import { sessionCookiesWithId } from "./support/session";
import { freezeBookingClock, resetBookingClock, LOCALES } from "./helpers";
import { cairoDay, formatTime } from "../../src/lib/time";
import ar from "../../messages/ar.json" with { type: "json" };
import en from "../../messages/en.json" with { type: "json" };

const expect = baseExpect.configure({ timeout: 30_000 });
test.describe.configure({ mode: "serial", timeout: 180_000 });
test.use({ timezoneId: "America/Los_Angeles", viewport: { width: 360, height: 800 } });
const fixtures = [
  { name: "spring", creation: "2026-04-23T16:00:00Z", session: "2026-04-24T12:00:00Z", cutoff: "2026-04-24T00:00:00Z", day: "2026-04-24", wall: "15:00", boundary: "2026-04-23T22:00:00Z", samples: ["2026-04-23T21:59:59Z", "2026-04-23T22:00:00Z", "2026-04-24T00:00:00Z"] },
  { name: "autumn", creation: "2026-10-29T16:00:00Z", session: "2026-10-30T12:00:00Z", cutoff: "2026-10-30T00:00:00Z", day: "2026-10-30", wall: "14:00", boundary: "2026-10-29T21:00:00Z", samples: ["2026-10-29T20:59:59Z", "2026-10-29T21:00:00Z", "2026-10-29T22:00:00Z", "2026-10-30T00:00:00Z"] },
] as const;

test.afterEach(async ({ request, page }) => { await resetBookingClock(request, page); });
for (const f of fixtures) for (const locale of LOCALES) for (const kind of ["guest", "client"] as const) {
  test(`Stage 5 DST ${f.name} ${locale.code} ${kind}: exact UTC, transition/repeated hour, eight-hour cutoff and replay`, async ({ page, request, baseURL }) => {
    expect(process.env.SAKINAH_TEST_DST_RUN).toBe("1"); expect(baseURL).toBe("http://localhost:3005");
    await page.clock.install({ time: new Date(f.creation) });
    await freezeBookingClock(request, page, f.creation);
    const invalid = await request.post("/api/dev/clock", { data: { instant: f.creation.slice(0, -1) } }); expect(invalid.status()).toBe(400);
    const sql = await connectTestDatabase(process.env);
    try {
      bookingDb(sql);
      const fixture = await reservationFixture({ sql } as BookingHarness);
      await sql`update availability_slots set starts_at=${f.session},created_at=${f.creation},updated_at=${f.creation} where id=${fixture.slotId}`;
      await sql`insert into weekly_days_off (professional_id,weekdays,updated_at) values (${fixture.professionalId},ARRAY[]::smallint[],${f.creation})`;
      let account: Awaited<ReturnType<typeof createTestAccount>> | undefined;
      if (kind === "client") {
        account = await createTestAccount("client", { now: new Date(f.creation) });
        const login = await sessionCookiesWithId(account.email, account.password, baseURL!);
        if (!login.sessionId) throw new Error("Missing isolated session identity");
        await seedAppSession(login.sessionId, account.id, false, new Date(f.creation)); await page.context().addCookies(login.cookies);
        const [session] = await sql`select created_at,last_seen_at from app_sessions where id=${login.sessionId}`;
        const [profile] = await sql`select created_at,updated_at,terms_accepted_at from profiles where id=${account.id}`;
        const [identity] = await sql`select created_at,email_confirmed_at from users where id=${account.id}`;
        for (const row of [session,profile,identity]) for (const instant of Object.values(row)) expect(new Date(instant as string).toISOString()).toBe(new Date(f.creation).toISOString());
      }
      const m = locale.code === "ar" ? ar : en, t = m.reservation;
      await page.goto(`${locale.path}/professionals/${fixture.professionalId}/slots?day=${f.day}&slot=${fixture.slotId}`);
      expect(await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone)).toBe("America/Los_Angeles");
      await expect(page.locator(`[data-day="${f.day}"]`)).toHaveAttribute("aria-pressed", "true");
      expect(cairoDay(f.session)).toMatchObject({ key: f.day, weekday: 5 });
      expect(cairoDay(f.boundary).key).toBe(f.name === "spring" ? f.day : "2026-10-29");
      await expect(page.getByTestId("selection")).toHaveAttribute("data-starts-at", new Date(f.session).toISOString());
      const wall = new Intl.DateTimeFormat("en-GB", { timeZone:"Africa/Cairo", hour:"2-digit", minute:"2-digit", hourCycle:"h23" }).format(new Date(f.session));
      expect(wall).toBe(f.wall);
      await page.getByRole("button", { name:t.continue, exact:true }).click(); await expect(page).toHaveURL(/\/reserve\?attempt=/);
      const attemptId = new URL(page.url()).searchParams.get("attempt")!;
      let replay: { url:string; action:string; contentType:string; body:Buffer } | undefined;
      await page.route("**/reserve?attempt=*", async (route) => {
        const req = route.request(), headers = req.headers();
        if (req.method() === "POST" && headers["next-action"]) replay = { url:req.url(), action:headers["next-action"], contentType:headers["content-type"], body:req.postDataBuffer()! };
        await route.continue();
      });
      for (const [name,value] of [[t.name,"Synthetic Client"],[t.mobile,account?.mobile ?? "01012345678"],[t.email,account?.email ?? "dst@example.test"]]) await page.getByRole("textbox", { name,exact:false }).fill(value);
      for (const name of [t.policyTick,t.consentTick]) { const box=page.getByRole("checkbox",{name,exact:true}); await box.focus(); await box.press("Space"); }
      await page.getByRole("button",{name:t.submit,exact:true}).click(); await expect(page).toHaveURL(/\/reserve\/summary\//);
      await page.unroute("**/reserve?attempt=*");
      const [before] = await sql`select * from bookings where attempt_id=${attemptId}`;
      expect(new Date(before.created_at).toISOString()).toBe(new Date(f.creation).toISOString());
      expect(new Date(before.session_starts_at_snapshot).toISOString()).toBe(new Date(f.session).toISOString());
      expect(new Date(before.upload_cutoff_at).toISOString()).toBe(new Date(f.cutoff).toISOString());
      for (const field of ["policy_accepted_at","data_consent_accepted_at","updated_at"]) expect(new Date(before[field]).toISOString()).toBe(new Date(f.creation).toISOString());
      const [attempt] = await sql`select created_at,updated_at from booking_attempts where id=${attemptId}`;
      for (const value of Object.values(attempt)) expect(new Date(value as string).toISOString()).toBe(new Date(f.creation).toISOString());
      expect(Date.parse(f.cutoff)-Date.parse(f.creation)).toBe(8*3_600_000);
      await expect(page.getByTestId("upload-countdown")).toHaveAttribute("data-remaining-ms",String(8*3_600_000));
      const reference = before.reference, cutoffText = await page.getByTestId("cutoff").textContent();
      await expect(page.getByTestId("reservation-summary")).toContainText(formatTime(f.session,locale.code));
      if (!replay) throw new Error("Reservation submission was not captured");
      for (const instant of f.samples) {
        await freezeBookingClock(request,page,instant); await page.reload();
        await expect(page.getByTestId("reference")).toHaveText(reference);
        await expect(page.getByTestId("cutoff")).toHaveText(cutoffText!);
        await expect(page.getByTestId("upload-countdown")).toHaveAttribute("data-remaining-ms",String(Date.parse(f.cutoff)-Date.parse(instant)));
        const response = await page.request.post(replay.url,{headers:{"next-action":replay.action,"content-type":replay.contentType,origin:baseURL!},data:replay.body});
        expect(response.ok()).toBe(true); const body = await response.text(); expect(body).toContain(reference); expect(body).not.toContain("booking.replayConflict");
        const [stored] = await sql`select * from bookings where attempt_id=${attemptId}`;
        expect(stored).toEqual(before);
        expect((await sql`select state from availability_slots where id=${fixture.slotId}`)[0].state).toBe("held");
      }
      expect(await sql`select id from bookings where attempt_id=${attemptId}`).toHaveLength(1);
      await page.screenshot({ path:test.info().outputPath(`dst-${f.name}-${locale.code}-${kind}.png`), fullPage:true });
    } finally { await sql.end({ timeout:5 }); }
  });
}
