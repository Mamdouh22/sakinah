import { connectTestDatabase } from "../../../src/lib/db/test-target";
import type postgres from "postgres";
import { cairoDay, cairoWallClockToUtc } from "../../../src/lib/time";
import { createTestAccount, loadTestEnv, seedAppSession, type TestAccount } from "./accounts";
import { sessionCookiesWithId, type BrowserCookie } from "./session";
import { randomInt, randomUUID } from "node:crypto";
import { now } from "../../../src/lib/auth/clock";
import { calculateCreationDeadlines } from "../../../src/lib/booking/notice";
import { createBookingOffer } from "../../../src/lib/booking/terms";

/**
 * Helpers for the slice 004 specs whose tests each need their OWN professional (the weekly day off belongs to the account,
 * and tests run in parallel): a new signed-in professional, and direct database writes for states the screens never create.
 */

/** A new professional account, signed in, with its app session seeded. Cookies are for `browser.newContext().addCookies`. */
export async function freshPro(base: string): Promise<{ pro: TestAccount; cookies: BrowserCookie[] }> {
  const account = await createTestAccount("professional", { fullName: "Mona Ali" });
  let login = await sessionCookiesWithId(account.email, account.password, base).catch(() => null);
  for (let attempt = 1; !login && attempt < 4; attempt++) {
    await new Promise((done) => setTimeout(done, 2000 * attempt));
    login = await sessionCookiesWithId(account.email, account.password, base).catch(() => null);
  }
  if (!login?.sessionId) throw new Error("The test session has no session id.");
  await seedAppSession(login.sessionId, account.id);
  return { pro: account, cookies: login.cookies };
}

async function withSql<T>(run: (sql: postgres.Sql) => Promise<T>): Promise<T> {
  loadTestEnv();
  const sql = await connectTestDatabase(process.env);
  try {
    return await run(sql);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** Writes slots straight to the database, in any state, on a Cairo day: `[hour, minute, minutes, state]`. */
export async function seedSlotsOn(proId: string, dayKey: string, rows: [number, number, number, string][]) {
  await withSql(async (sql) => {
    const day = cairoDay(`${dayKey}T12:00:00Z`);
    for (const [h, m, d, state] of rows) {
      await sql`insert into availability_slots (professional_id, starts_at, duration_minutes, state) values (${proId}, ${cairoWallClockToUtc(day, h, m).toISOString()}, ${d}, ${state}::slot_state)`;
    }
  });
}

/** Writes a closure straight to the database: a whole day, or `[from, to)` hours on that day. */
export async function seedClosureOn(proId: string, dayKey: string, over: { fromHour?: number; toHour?: number; reason?: string } = {}) {
  await withSql(async (sql) => {
    const day = cairoDay(`${dayKey}T12:00:00Z`);
    const whole = over.fromHour === undefined || over.toHour === undefined;
    const from = whole ? null : cairoWallClockToUtc(day, over.fromHour as number, 0).toISOString();
    const to = whole ? null : cairoWallClockToUtc(day, over.toHour as number, 0).toISOString();
    await sql`insert into availability_closures (professional_id, cairo_date, whole_day, starts_at, ends_at, reason) values (${proId}, ${dayKey}, ${whole}, ${from}, ${to}, ${over.reason ?? null})`;
  });
}

/** The required 004 refusal regressions retain a real booking as well as its protected slot. No provider identity is added. */
export async function seedProtectedReservationOn(proId: string, dayKey: string, confirmed = false) {
  const id = randomUUID(), attemptId = randomUUID(), slotId = randomUUID(), offerId = randomUUID();
  const created = now(), startsAt = cairoWallClockToUtc(cairoDay(`${dayKey}T12:00Z`), 10, 0);
  const deadlines = calculateCreationDeadlines(created, startsAt, 24, "standard");
  const terms = createBookingOffer({ settings: { priceIndividualMinor: 50000, priceCoupleMinor: 90000, holdHours: 24, policyAr: null, policyEn: "Synthetic policy", revision: 1, instapayAddress: "synthetic@instapay" },
    locale: "en", sessionType: "individual", mandatoryFloor: { text: "Synthetic floor", version: "DRAFT-floor" },
    consent: { text: "DRAFT synthetic consent", version: "DRAFT-consent", language: "en", approved: false }, production: false }, offerId);
  if (!deadlines || !terms.ok) throw new Error("Invalid protected reservation fixture");
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const reference = `TH-${Array.from({ length: 5 }, () => alphabet[randomInt(alphabet.length)]).join("")}`;
  const before = await withSql((sql) => sql.begin(async (tx) => {
    await tx`insert into availability_slots (id, professional_id, starts_at, duration_minutes, state, created_at, updated_at)
      values (${slotId}, ${proId}, ${startsAt}, 60, ${confirmed ? "confirmed" : "held"}::slot_state, ${created}, ${created})`;
    await tx`insert into booking_attempts (id, capability_hash, professional_id, slot_id, original_slot_id, locale, offers, current_offer_id, input_fingerprint, created_at, updated_at)
      values (${attemptId}, ${randomUUID()}, ${proId}, ${slotId}, ${slotId}, 'en', ${tx.json({ [offerId]: terms.offer })}::jsonb, ${offerId}, 'synthetic-fixture', ${created}, ${created})`;
    await tx`insert into bookings (id, reference, slot_id, professional_id, original_slot_id, client_name, client_email, client_mobile, session_type, price_minor,
      policy_snapshot, policy_language, policy_accepted_at, mandatory_floor_snapshot, terms_revision, data_consent_snapshot, data_consent_version, data_consent_language, data_consent_accepted_at,
      status, notice_class, hold_hours_snapshot, created_at, updated_at, configured_hold_expires_at, upload_cutoff_at, standard_review_deadline_at, session_starts_at_snapshot, duration_minutes_snapshot, session_link, version, attempt_id)
      values (${id}, ${reference}, ${slotId}, ${proId}, ${slotId}, 'Synthetic Client', 'synthetic@example.test', '+201012345678', 'individual', 50000,
        'Synthetic policy', 'en', ${created}, 'Synthetic floor', 1, 'DRAFT synthetic consent', 'DRAFT-consent', 'en', ${created},
        ${confirmed ? "confirmed" : "awaiting"}::booking_status, 'standard', 24, ${created}, ${created}, ${deadlines.configuredHoldExpiresAt}, ${deadlines.uploadCutoffAt}, ${deadlines.standardReviewDeadlineAt}, ${startsAt}, 60,
        ${confirmed ? "https://meet.example.test/protected" : null}, 1, ${attemptId})`;
    return { booking: (await tx`select * from bookings where id=${id} and professional_id=${proId}`)[0],
      slot: (await tx`select * from availability_slots where id=${slotId} and professional_id=${proId}`)[0] };
  }));
  const read = () => withSql(async (sql) => ({ booking: (await sql`select * from bookings where id=${id} and professional_id=${proId}`)[0],
    slot: (await sql`select * from availability_slots where id=${slotId} and professional_id=${proId}`)[0] }));
  return {
    before, read,
    cleanup: () => withSql((sql) => sql.begin(async (tx) => {
      await tx`delete from bookings where id=${id} and professional_id=${proId} and attempt_id=${attemptId}`;
      await tx`delete from booking_attempts where id=${attemptId} and professional_id=${proId}`;
      await tx`delete from availability_slots where id=${slotId} and professional_id=${proId}`;
    })),
  };
}
