import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { completeContinuation, createContinuation, issueContinuationToken, permitsContinuation, readContinuation, type ContinuationAuthority } from "@/lib/booking/continuation";
import { readForm, readSummary, reserve } from "@/lib/booking/repo";
import { confirmEmailCore, resendConfirmationCore, type ConfirmDeps } from "@/lib/auth/confirm-email";
import { signUpCore, type SignUpDeps } from "@/lib/auth/sign-up";
import { consumeToken, hashToken, isTokenUsable, issueTokenInTransaction } from "@/lib/auth/tokens";
import { accountTokens, bookingContinuations } from "@/lib/db/schema";
import { safeNextPath } from "@/lib/auth/redirects";
import { makeConfirmationProof, parseConfirmationProof } from "@/lib/booking/continuation-proof";
import { withProfessionalWriteLock } from "@/lib/availability/write-lock";
import { bounded, createBookingHarness, observeBlocked, type BookingHarness } from "./harness";
import { bookingDb, reservationFixture, RESERVATION_NOW, syntheticMobile } from "./fixtures";

const T0 = RESERVATION_NOW, later = new Date(T0.getTime() + 61_000);
const denied = { ok: false, code: "booking.authority" };
describe("Stage 4B offline continuation boundaries", () => {
  it("authenticates cross-device context cookies and refuses changed IDs, signatures and malformed values", () => {
    const accountId = randomUUID(), tokenId = randomUUID(), id = randomUUID(), secret = "synthetic-proof-key";
    const value = makeConfirmationProof(accountId, tokenId, id, secret);
    expect(parseConfirmationProof(id, value, secret)).toEqual({ id, accountId, tokenId });
    for (const changed of [value.replace(accountId, randomUUID()), value.replace(tokenId, randomUUID()), `${value}.extra`, value.slice(1), "", "malformed"]) expect(parseConfirmationProof(id, changed, secret)).toBeNull();
    expect(parseConfirmationProof(randomUUID(), value, secret)).toBeNull();
    expect(parseConfirmationProof(id, value, "wrong-key")).toBeNull();
  });
  it("requires the exact account, token, context and successful consumption", () => {
    const row = { id: randomUUID(), secretHash: "private", signupAccountId: randomUUID(), confirmationTokenId: randomUUID(), confirmationConsumedAt: T0 } as typeof bookingContinuations.$inferSelect;
    const proof = { id: row.id, accountId: row.signupAccountId!, tokenId: row.confirmationTokenId! };
    expect(permitsContinuation(row, proof)).toBe(true);
    for (const field of ["id", "accountId", "tokenId"] as const) expect(permitsContinuation(row, { ...proof, [field]: randomUUID() })).toBe(false);
    expect(permitsContinuation({ ...row, confirmationConsumedAt: null }, proof)).toBe(false);
    expect(permitsContinuation(row, { id: row.id, secretHash: "wrong" })).toBe(false);
  });
  it("allows only the exact client bridge; hostile and role-incompatible returns refuse", () => {
    const bridge = `/reserve/continue/${randomUUID()}`;
    for (const value of [bridge, `/en${bridge}`]) expect(safeNextPath(value, "client")).toBe(value);
    for (const value of [`${bridge}?next=/client`, `${bridge}/extra`, `${bridge}#x`, `/reserve?attempt=${randomUUID()}`, `https://example.test${bridge}`, `//example.test${bridge}`, `/reserve/continue/%2e%2e`, bridge.replace("reserve", "re%2573erve")]) expect(safeNextPath(value, "client")).toBe("/client/next-session");
    for (const role of ["professional", "admin", "applicant", "rejected"] as const) expect(safeNextPath(bridge, role)).not.toBe(bridge);
  });
  it("refuses malformed contexts and unverified/wrong-role claims before SQL", async () => {
    const db = {} as never, authority = { id: "bad", secretHash: "bad" };
    expect(await readContinuation(db, authority)).toBeNull();
    expect(await createContinuation(db, "bad", "bad", "bad", "en", T0)).toEqual(denied);
    for (const client of [{ role: "client", verified: false }, { role: "professional", verified: true }]) expect(await completeContinuation(db, authority, { ...client, accountId: randomUUID(), email: "client@example.test" }, T0)).toEqual(denied);
  });
});

describe.skipIf(process.env.SAKINAH_TEST_RUN_LOCAL_POSITIVE !== "1")("Stage 4B local continuation integration", () => {
  let h: BookingHarness, sequence = 710_000;
  const queued: { to: string; token: string; locale: string }[] = [], confirmed = new Set<string>();
  beforeAll(async () => { h = await createBookingHarness(); });
  afterAll(async () => { if (h) { await h.close(); console.info("Stage 4B runSchemasCleaned=true"); } });
  function confirmation(booking?: ContinuationAuthority, now = later): ConfirmDeps {
    return { db: bookingDb(h.sql), booking, now: () => now, hmacSecret: "synthetic-stage4b", auth: { isConfirmed: async (id) => confirmed.has(id), confirmEmail: async (id) => { confirmed.add(id); return true; } }, queueConfirmation: (m) => { queued.push(m); }, afterConfirmed: async () => {} };
  }
  async function client(email = `${randomUUID()}@example.test`, role = "client") {
    const id = randomUUID(), mobile = syntheticMobile(sequence++);
    await h.sql`insert into users (id,email,email_confirmed_at,created_at) values (${id},${email},${T0},${T0})`;
    await h.sql`insert into profiles (id,full_name,email,mobile,role,preferred_language,terms_accepted_at,created_at,updated_at) values (${id},'Synthetic Client',${email},${mobile},${role}::account_role,'en',${T0},${T0},${T0})`;
    return { accountId: id, role, email, mobile, verified: true };
  }
  async function context(book = true, email = `${randomUUID()}@example.test`) {
    const f = await reservationFixture(h);
    f.input.contact.email = email;
    const result = book ? await reserve(f.deps, f.input) : null;
    if (result && !result.ok) throw new Error("Synthetic reservation failed");
    const secretHash = randomUUID();
    const created = await createContinuation(f.deps.db, f.input.attemptId, f.deps.authority.kind === "guest" ? f.deps.authority.capabilityHash : "", secretHash, "en", T0);
    if (!created.ok) throw new Error("Synthetic context failed");
    return { ...f, authority: { id: created.id, secretHash }, bookingId: result?.ok ? result.booking.id : null, email };
  }
  async function bound() {
    const f = await context(), c = await client(f.email);
    const token = await issueContinuationToken(f.deps.db, f.authority, c.accountId, T0, "signup");
    return { ...f, c, token };
  }
  async function stored(id: string) { return (await h.sql`select * from bookings where id=${id}`)[0]; }
  function signupDeps(booking: ContinuationAuthority): SignUpDeps {
    return { db: bookingDb(h.sql), booking, hmacSecret: "synthetic-stage4b", now: () => T0, originAddress: randomUUID(),
      auth: { createUser: async (email) => { const id = randomUUID(); await h.sql`insert into users (id,email,created_at) values (${id},${email},${T0})`; return { ok: true, id }; }, deleteUser: async (id) => { await h.sql`delete from users where id=${id}`; } }, queueConfirmation: (m) => { queued.push(m); } };
  }
  const signupInput = (email: string, mobile: string) => ({ fullName: "Synthetic Client", email, mobile, password: "Synthetic123", passwordConfirm: "Synthetic123", acceptTerms: "on", locale: "en" });

  it("keeps abandoned, failed and unconfirmed signup guest-first with unchanged replay and snapshots", async () => {
    const f = await context(), before = await stored(f.bookingId!);
    expect((await readSummary(f.deps, f.bookingId!)).ok).toBe(true);
    const deps = signupDeps(f.authority);
    expect(await signUpCore({ ...deps, auth: { ...deps.auth, createUser: async () => ({ ok: false, reason: "failed" }) } }, signupInput(f.email, syntheticMobile(sequence++)))).toEqual({ ok: false, code: "auth.genericError" });
    expect(await signUpCore(deps, signupInput(f.email, syntheticMobile(sequence++)))).toEqual({ ok: true, email: "" });
    const row = await readContinuation(f.deps.db, f.authority);
    expect(row?.signupAccountId).toBeTruthy(); expect(row?.confirmationConsumedAt).toBeNull();
    expect(await completeContinuation(f.deps.db, f.authority, { accountId: row!.signupAccountId!, email: f.email, role: "client", verified: false }, later)).toEqual(denied);
    expect(await stored(f.bookingId!)).toEqual(before);
    expect((await readSummary(f.deps, f.bookingId!)).ok).toBe(true);
    expect((await reserve(f.deps, f.input)).ok).toBe(true);
    expect(await reserve(f.deps, { ...f.input, notes: "changed" })).toMatchObject({ ok: false, code: "booking.replayConflict" });
  });
  it("neutral duplicate email/mobile/provider-only outcomes never mint a token or guess an account", async () => {
    const existing = await client(), f = await context(), count = queued.length;
    for (const input of [signupInput(existing.email, syntheticMobile(sequence++)), signupInput(`${randomUUID()}@example.test`, existing.mobile)]) expect(await signUpCore(signupDeps(f.authority), input)).toEqual({ ok: true, email: "" });
    const deps = signupDeps(f.authority);
    expect(await signUpCore({ ...deps, auth: { ...deps.auth, createUser: async () => ({ ok: false, reason: "exists" }) } }, signupInput(f.email, syntheticMobile(sequence++)))).toEqual({ ok: true, email: "" });
    expect(queued).toHaveLength(count);
    expect(await readContinuation(f.deps.db, f.authority)).toMatchObject({ signupAccountId: null, confirmationTokenId: null });
    expect(await resendConfirmationCore(confirmation(f.authority), { identifier: existing.email })).toEqual({ ok: true });
    expect(queued).toHaveLength(count);
  });
  it("single-use exact token returns cross-device context only; verified sign-in is still required", async () => {
    const f = await bound(), row = await readContinuation(f.deps.db, f.authority);
    const result = await confirmEmailCore(confirmation(), f.token);
    expect(result).toEqual({ ok: true, continuation: { id: row!.id, locale: "en", accountId: f.c.accountId, tokenId: row!.confirmationTokenId } });
    const proof = { id: row!.id, accountId: f.c.accountId, tokenId: row!.confirmationTokenId! };
    expect(await completeContinuation(f.deps.db, proof, { ...f.c, verified: false }, later)).toEqual(denied);
    expect(await completeContinuation(f.deps.db, proof, f.c, later)).toEqual({ ok: true, bookingId: f.bookingId });
    expect(await confirmEmailCore(confirmation(), f.token)).toEqual({ ok: false, code: "auth.linkInvalid" });
  });
  it("refuses wrong account/token, expired and replaced links without modifying the guest booking", async () => {
    const f = await bound(), row = await readContinuation(f.deps.db, f.authority);
    for (const proof of [{ id: row!.id, accountId: randomUUID(), tokenId: row!.confirmationTokenId! }, { id: row!.id, accountId: f.c.accountId, tokenId: randomUUID() }]) expect(await readContinuation(f.deps.db, proof)).toBeNull();
    expect(await consumeToken(f.deps.db, f.token, "confirm_email", new Date(T0.getTime() + 86_400_000))).toBeNull();
    const next = await issueContinuationToken(f.deps.db, f.authority, f.c.accountId, later, "resend");
    expect(await confirmEmailCore(confirmation(), f.token)).toEqual({ ok: false, code: "auth.linkInvalid" });
    expect(await isTokenUsable(f.deps.db, next, "confirm_email", later)).toBe(true);
    expect((await readSummary(f.deps, f.bookingId!)).ok).toBe(true);
  });
  it("rejects wrong email/role/phone-only/foreign owner and capability, with one generic refusal", async () => {
    const f = await bound(), before = await stored(f.bookingId!), other = await client();
    for (const c of [{ ...f.c, email: "wrong@example.test" }, { ...f.c, role: "professional" }, { ...f.c, role: "admin" }, { ...f.c, verified: false }, { ...other, email: f.email }]) expect(await completeContinuation(f.deps.db, f.authority, c, later)).toEqual(denied);
    expect(await completeContinuation(f.deps.db, { ...f.authority, secretHash: "foreign" }, f.c, later)).toEqual(denied);
    expect(await stored(f.bookingId!)).toEqual(before);
    await h.sql`update bookings set client_account_id=${other.accountId} where id=${f.bookingId!}`;
    expect(await completeContinuation(f.deps.db, f.authority, f.c, later)).toEqual(denied);
  });
  it("existing verified account attaches only its specific capability, atomically and idempotently", async () => {
    const c = await client(), first = await context(true, c.email), second = await context(true, c.email), before = await stored(first.bookingId!);
    const results = await Promise.all(Array.from({ length: 3 }, () => completeContinuation(first.deps.db, first.authority, { ...c, email: c.email.toUpperCase() }, later)));
    for (const result of results) expect(result).toEqual({ ok: true, bookingId: first.bookingId });
    expect(await stored(first.bookingId!)).toEqual({ ...before, client_account_id: c.accountId });
    expect((await stored(second.bookingId!)).client_account_id).toBeNull();
    expect((await readContinuation(first.deps.db, first.authority))?.consumedAt).toEqual(later);
    expect((await readSummary({ ...first.deps, authority: { kind: "client", accountId: c.accountId, verified: true } }, first.bookingId!)).ok).toBe(true);
    expect((await reserve(first.deps, first.input)).ok).toBe(true);
  });
  it("multiple pending contexts remain independent on resend and confirmation; no latest-account sweep", async () => {
    const f = await bound(), second = await context(true, f.email);
    const next = await issueContinuationToken(second.deps.db, second.authority, f.c.accountId, later, "signup");
    expect((await readContinuation(f.deps.db, f.authority))?.confirmationTokenId).toBeNull();
    const response = await confirmEmailCore(confirmation(), next);
    expect(response.ok && response.continuation?.id).toBe(second.authority.id);
    expect((await stored(f.bookingId!)).client_account_id).toBeNull();
    expect((await stored(second.bookingId!)).client_account_id).toBeNull();
    expect(await completeContinuation(second.deps.db, second.authority, f.c, later)).toEqual({ ok: true, bookingId: second.bookingId });
    expect((await stored(f.bookingId!)).client_account_id).toBeNull();
  });
  it("rolls token replacement back on interrupted issuance or an unauthorised binding", async () => {
    const f = await bound(), row = await readContinuation(f.deps.db, f.authority);
    await expect(issueContinuationToken(f.deps.db, { ...f.authority, secretHash: "forged" }, f.c.accountId, later, "resend")).rejects.toThrow("binding refused");
    await expect(f.deps.db.transaction(async (tx) => { await issueTokenInTransaction(tx, f.c.accountId, "confirm_email", later, row!.id); throw new Error("interrupted before binding"); })).rejects.toThrow("interrupted before binding");
    expect(await isTokenUsable(f.deps.db, f.token, "confirm_email", later)).toBe(true);
    expect(await readContinuation(f.deps.db, f.authority)).toEqual(row);
    expect((await stored(f.bookingId!)).client_account_id).toBeNull();
  });
  it("recovers after atomic issuance before mail with a new authorised resend token", async () => {
    const f = await context(), deps = signupDeps(f.authority);
    await expect(signUpCore({ ...deps, queueConfirmation: () => { throw new Error("mail interrupted"); } }, signupInput(f.email, syntheticMobile(sequence++)))).rejects.toThrow("mail interrupted");
    const row = await readContinuation(f.deps.db, f.authority);
    expect(row?.confirmationTokenId).toBeTruthy();
    const count = queued.length;
    expect(await resendConfirmationCore(confirmation(f.authority), { identifier: f.email })).toEqual({ ok: true });
    expect(queued).toHaveLength(count + 1);
    expect(await readContinuation(f.deps.db, f.authority)).toMatchObject({ signupAccountId: row!.signupAccountId, confirmationConsumedAt: null });
    expect((await readSummary(f.deps, f.bookingId!)).ok).toBe(true);
  });
  it("provider interruption consumes the link permanently; exact-capability resend recovers", async () => {
    const f = await bound(), d = confirmation();
    expect(await confirmEmailCore({ ...d, auth: { ...d.auth, confirmEmail: async () => false } }, f.token)).toEqual({ ok: false, code: "auth.genericError" });
    expect((await readContinuation(f.deps.db, f.authority))?.confirmationConsumedAt).toEqual(later);
    expect(await confirmEmailCore(d, f.token)).toEqual({ ok: false, code: "auth.linkInvalid" });
    await resendConfirmationCore(confirmation(f.authority), { identifier: f.email });
    const replacement = queued.at(-1)!;
    expect(await confirmEmailCore(d, replacement.token)).toMatchObject({ ok: true, continuation: { id: f.authority.id } });
    expect(await completeContinuation(f.deps.db, f.authority, f.c, later)).toEqual({ ok: true, bookingId: f.bookingId });
  });
  it("lost return-context response recovers through original capability and verified sign-in, never used-token replay", async () => {
    const f = await bound();
    await confirmEmailCore(confirmation(), f.token); // Response deliberately lost.
    expect(await confirmEmailCore(confirmation(), f.token)).toEqual({ ok: false, code: "auth.linkInvalid" });
    expect(await completeContinuation(f.deps.db, f.authority, f.c, later)).toEqual({ ok: true, bookingId: f.bookingId });
  });
  it("serializes concurrent resend/confirm/attach through profile → tokens → contexts without deadlock", async () => {
    const f = await bound(), sql = await h.connection(), otherDb = bookingDb(sql);
    const results = await Promise.all([
      resendConfirmationCore({ ...confirmation(f.authority), db: otherDb }, { identifier: f.email }),
      confirmEmailCore(confirmation(), f.token),
      completeContinuation(f.deps.db, f.authority, f.c, later),
    ]);
    expect(results[0].ok).toBe(true); expect(results[2]).toEqual({ ok: true, bookingId: f.bookingId });
    expect(await confirmEmailCore(confirmation(), f.token)).toEqual({ ok: false, code: "auth.linkInvalid" });
    expect((await stored(f.bookingId!)).client_account_id).toBe(f.c.accountId);
  });
  it("coordinates real lock waits: replacement commit precedes waiting confirmation and attachment", async () => {
    const f = await bound(), a = await h.connection(), b = await h.connection(), c = await h.connection();
    const [pa] = await a`select pg_backend_pid() as pid`, [pb] = await b`select pg_backend_pid() as pid`, [pc] = await c`select pg_backend_pid() as pid`;
    let signal!: () => void, release!: () => void;
    const arrived = new Promise<void>((resolve) => { signal = resolve; }), released = new Promise<void>((resolve) => { release = resolve; });
    const first = bookingDb(a).transaction(async (tx) => {
      const issued = await issueTokenInTransaction(tx, f.c.accountId, "confirm_email", later, f.authority.id);
      await tx.update(bookingContinuations).set({ confirmationTokenId: issued.tokenId, confirmationConsumedAt: null, updatedAt: later }).where(eq(bookingContinuations.id, f.authority.id));
      signal(); await bounded(released, "replacement commit"); return issued.token;
    });
    let confirmation: ReturnType<typeof confirmEmailCore> | undefined, attachment: ReturnType<typeof completeContinuation> | undefined;
    try {
      await bounded(arrived, "replacement lock arrival");
      confirmation = confirmEmailCore({ ...confirmationDeps(), db: bookingDb(b) }, f.token);
      await observeBlocked(h.sql, pb.pid, pa.pid);
      attachment = completeContinuation(bookingDb(c), f.authority, f.c, later);
      await observeBlocked(h.sql, pc.pid, pa.pid);
    } finally { release(); }
    const replacement = await bounded(first, "replacement completion");
    expect(await bounded(confirmation!, "waiting confirmation")).toEqual({ ok: false, code: "auth.linkInvalid" });
    expect(await bounded(attachment!, "waiting attachment")).toEqual({ ok: true, bookingId: f.bookingId });
    expect(await isTokenUsable(f.deps.db, replacement, "confirm_email", later)).toBe(true);
    expect((await stored(f.bookingId!)).client_account_id).toBe(f.c.accountId);
    function confirmationDeps() { return { db: f.deps.db, now: () => later, hmacSecret: "synthetic-stage4b", auth: { isConfirmed: async () => false, confirmEmail: async () => true }, queueConfirmation: () => {}, afterConfirmed: async () => {} }; }
  });
  it("coordinates confirmation before provider delivery with resend: old cross-device proof refuses after rebind", async () => {
    const f = await bound(), other = await h.connection();
    let signal!: () => void, release!: () => void;
    const arrived = new Promise<void>((resolve) => { signal = resolve; }), released = new Promise<void>((resolve) => { release = resolve; });
    const d = confirmation();
    const first = confirmEmailCore({ ...d, auth: { ...d.auth, confirmEmail: async () => { signal(); await bounded(released, "provider delivery"); return true; } } }, f.token);
    try {
      await bounded(arrived, "confirmation committed before provider");
      expect((await readContinuation(f.deps.db, f.authority))?.confirmationConsumedAt).toEqual(later);
      expect(await resendConfirmationCore({ ...confirmation(f.authority), db: bookingDb(other) }, { identifier: f.email })).toEqual({ ok: true });
    } finally { release(); }
    const result = await bounded(first, "provider response");
    expect(result.ok).toBe(true);
    if (!result.ok || !result.continuation) throw new Error("Expected exact consumed context");
    expect(await readContinuation(f.deps.db, result.continuation)).toBeNull();
    expect(await confirmEmailCore(d, f.token)).toEqual({ ok: false, code: "auth.linkInvalid" });
    expect(await completeContinuation(f.deps.db, f.authority, f.c, later)).toEqual({ ok: true, bookingId: f.bookingId });
  });
  it("honours exact database token/account and booking/attempt bindings", async () => {
    const f = await bound(), other = await client(), row = await readContinuation(f.deps.db, f.authority);
    await expect(h.sql`update booking_continuations set signup_account_id=${other.accountId} where id=${row!.id}`).rejects.toMatchObject({ code: "23503" });
    const second = await context();
    await expect(h.sql`update booking_continuations set booking_id=${second.bookingId!} where id=${row!.id}`).rejects.toMatchObject({ code: "23503" });
    const [token] = await f.deps.db.select().from(accountTokens).where(and(eq(accountTokens.id, row!.confirmationTokenId!), eq(accountTokens.accountId, f.c.accountId)));
    expect(token.tokenHash).toBe(hashToken(f.token));
  });
  it("coordinates continuation creation and reservation submit under the same parent without reversed FK locks", async () => {
    const f = await reservationFixture(h), a = await h.connection(), b = await h.connection(), c = await h.connection();
    const [pa] = await a`select pg_backend_pid() as pid`, [pb] = await b`select pg_backend_pid() as pid`, [pc] = await c`select pg_backend_pid() as pid`;
    let signal!: () => void, release!: () => void;
    const arrived = new Promise<void>((resolve) => { signal = resolve; }), released = new Promise<void>((resolve) => { release = resolve; });
    const parent = withProfessionalWriteLock(bookingDb(a), f.professionalId, async () => { signal(); await bounded(released, "context parent release"); });
    let created: ReturnType<typeof createContinuation> | undefined, submitted: ReturnType<typeof reserve> | undefined;
    try {
      await bounded(arrived, "context parent arrival");
      const hash = f.deps.authority.kind === "guest" ? f.deps.authority.capabilityHash : "";
      created = createContinuation(bookingDb(b), f.input.attemptId, hash, randomUUID(), "en", T0);
      await observeBlocked(h.sql, pb.pid, pa.pid);
      submitted = reserve({ ...f.deps, db: bookingDb(c) }, f.input);
      // The second waiter queues behind the first waiter's PostgreSQL tuple lock.
      await observeBlocked(h.sql, pc.pid, pb.pid);
    } finally { release(); }
    await bounded(parent, "context parent completion");
    expect((await bounded(created!, "context creation completion")).ok).toBe(true);
    expect((await bounded(submitted!, "context reservation completion")).ok).toBe(true);
    expect(await h.sql`select id from bookings where attempt_id=${f.input.attemptId}`).toHaveLength(1);
  });
  it("selection sign-in retains the exact attempt/slot/offer; stale return refuses without replacement", async () => {
    const f = await context(false), c = await client();
    expect(await completeContinuation(f.deps.db, f.authority, c, later)).toEqual({ ok: true, attemptId: f.input.attemptId });
    const deps = { ...f.deps, authority: { kind: "client" as const, accountId: c.accountId, verified: true as const } };
    const form = await readForm(deps, f.input.attemptId, "en");
    expect(form.ok && "form" in form && form.form?.offer.offerId).toBe(f.offer.offerId);
    await h.sql`delete from availability_slots where id=${f.slotId}`;
    expect(await readForm(deps, f.input.attemptId, "en")).toEqual({ ok: false, code: "booking.unavailable" });
    expect(await h.sql`select id from bookings where attempt_id=${f.input.attemptId}`).toHaveLength(0);
  });
});
