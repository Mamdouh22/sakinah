import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { notificationRecords, professionalApplications, profiles, reviewDecisions } from "@/lib/db/schema";
import type { EmailMessage } from "@/lib/email/types";
import { makeReviewable } from "@/lib/onboarding/applications-repo";
import { sendQueuedNotifications, type NotifyDeps } from "@/lib/onboarding/notifications";
import { decideCore } from "@/lib/onboarding/review";
import { createTestDb, type TestDb } from "../db/harness";
import { resetOnboarding, seedAdmin, seedApplicant } from "./seed";

/** Notifications (contracts/email-messages.md "Sending rules", research R-07): one email per event, sent only after the commit. */
let t: TestDb;
let adminId: string;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetOnboarding(t);
  adminId = await seedAdmin(t);
});

const NOW = new Date("2026-12-14T11:00:00Z");
const REASON = "Please send a clearer scan of the identity document.";

function mail(options: { fail?: boolean; adminEmail?: string } = {}) {
  const sent: EmailMessage[] = [];
  const deps: NotifyDeps = {
    db: t.db,
    now: () => NOW,
    baseUrl: "https://sakinah.test",
    adminEmail: options.adminEmail ?? "admin@example.test",
    send: async (message) => {
      sent.push(message);
      return !options.fail;
    },
  };
  return { sent, deps };
}

const records = () => t.db.select().from(notificationRecords);
const decide = (applicationId: string, over: Record<string, unknown> = {}) =>
  decideCore({ db: t.db, now: () => NOW, adminId }, { applicationId, versionNo: 1, decision: "approve", identityCheck: true, licenceCheck: true, ...over });

describe("one record per event", () => {
  it("making an application reviewable queues one admin record, and a second call adds none", async () => {
    const s = await seedApplicant(t, { status: "awaiting_email" });
    expect(await makeReviewable(t.db, s.accountId, NOW)).toBe(true);
    expect(await makeReviewable(t.db, s.accountId, NOW)).toBe(false);
    const rows = await records();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ event: "application_ready", applicationId: s.applicationId, versionNo: 1, status: "queued", language: "ar" });
  });

  it("a second run sends nothing more", async () => {
    const s = await seedApplicant(t, { status: "awaiting_email" });
    await makeReviewable(t.db, s.accountId, NOW);
    const { sent, deps } = mail();
    expect(await sendQueuedNotifications(deps)).toEqual({ sent: 1, failed: 0 });
    expect(await sendQueuedNotifications(deps)).toEqual({ sent: 0, failed: 0 });
    expect(sent).toHaveLength(1);
    expect((await records())[0]).toMatchObject({ status: "sent", failureCode: null });
  });

  it("the admin email goes to the admin address in Arabic", async () => {
    const s = await seedApplicant(t, { status: "awaiting_email" });
    await makeReviewable(t.db, s.accountId, NOW);
    const { sent, deps } = mail({ adminEmail: "team@example.test" });
    await sendQueuedNotifications(deps);
    expect(sent[0].to).toBe("team@example.test");
    expect(sent[0].html).toContain('lang="ar"');
    expect(sent[0].text).toContain("https://sakinah.test/admin/applications");
  });

  it("each decision queues one record for its own event", async () => {
    for (const [decision, event] of [["approve", "application_approved"], ["needs_info", "application_needs_info"], ["reject", "application_rejected"]] as const) {
      await resetOnboarding(t);
      adminId = await seedAdmin(t);
      const s = await seedApplicant(t);
      expect(await decide(s.applicationId!, { decision, reason: REASON })).toEqual({ ok: true });
      const rows = await records();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ event, versionNo: 1, status: "queued" });
    }
  });
});

describe("language and contents", () => {
  it("uses the applicant's language", async () => {
    for (const language of ["en", "ar"] as const) {
      await resetOnboarding(t);
      adminId = await seedAdmin(t);
      const s = await seedApplicant(t, { email: `person-${language}@example.test` });
      await t.db.update(profiles).set({ preferredLanguage: language }).where(eq(profiles.id, s.accountId));
      await decide(s.applicationId!, { decision: "reject", reason: REASON });
      const { sent, deps } = mail();
      await sendQueuedNotifications(deps);
      expect(sent).toHaveLength(1);
      expect(sent[0].to).toBe(`person-${language}@example.test`);
      expect(sent[0].html).toContain(`lang="${language}"`);
      expect(sent[0].text).toContain(REASON);
      expect(sent[0].text).toContain(language === "en" ? "https://sakinah.test/en/application/reapply" : "https://sakinah.test/application/reapply");
    }
  });

  it("an approval carries no reason and links to sign-in", async () => {
    const s = await seedApplicant(t);
    await decide(s.applicationId!);
    const { sent, deps } = mail();
    await sendQueuedNotifications(deps);
    expect(sent[0].text).toContain("https://sakinah.test/sign-in");
  });

  it("the stored record keeps no address, reason or number", async () => {
    const s = await seedApplicant(t);
    await decide(s.applicationId!, { decision: "needs_info", reason: REASON });
    const { deps } = mail();
    await sendQueuedNotifications(deps);
    const text = JSON.stringify(await records());
    expect(text).not.toContain(s.email);
    expect(text).not.toContain(REASON);
    expect(text).not.toContain("PSY-12345");
  });
});

describe("a failed email never changes a decision", () => {
  it("marks the record failed with a short code and leaves the decision, status and role alone", async () => {
    const s = await seedApplicant(t);
    expect(await decide(s.applicationId!)).toEqual({ ok: true });
    const { deps } = mail({ fail: true });
    expect(await sendQueuedNotifications(deps)).toEqual({ sent: 0, failed: 1 });

    expect((await records())[0]).toMatchObject({ status: "failed", failureCode: "send_failed" });
    const [application] = await t.db.select().from(professionalApplications).where(eq(professionalApplications.id, s.applicationId!));
    const [profile] = await t.db.select().from(profiles).where(eq(profiles.id, s.accountId));
    expect(application.status).toBe("approved");
    expect(profile.role).toBe("professional");
    expect(await t.db.select().from(reviewDecisions).where(eq(reviewDecisions.applicationId, s.applicationId!))).toHaveLength(1);
  });

  it("a failed record is not tried again", async () => {
    const s = await seedApplicant(t);
    await decide(s.applicationId!);
    await sendQueuedNotifications(mail({ fail: true }).deps);
    const { sent, deps } = mail();
    expect(await sendQueuedNotifications(deps)).toEqual({ sent: 0, failed: 0 });
    expect(sent).toHaveLength(0);
  });

  it("no admin address set gives the code no_recipient", async () => {
    const s = await seedApplicant(t, { status: "awaiting_email" });
    await makeReviewable(t.db, s.accountId, NOW);
    expect(await sendQueuedNotifications(mail({ adminEmail: "" }).deps)).toEqual({ sent: 0, failed: 1 });
    expect((await records())[0]).toMatchObject({ status: "failed", failureCode: "no_recipient" });
  });

  it("a sender that throws marks the record failed instead of crashing", async () => {
    const s = await seedApplicant(t);
    await decide(s.applicationId!);
    const { deps } = mail();
    const result = await sendQueuedNotifications({ ...deps, send: async () => { throw new Error("boom"); } });
    expect(result).toEqual({ sent: 0, failed: 1 });
    expect((await records())[0]).toMatchObject({ status: "failed", failureCode: "build_failed" });
  });
});

describe("sending happens only after the commit", () => {
  it("nothing is sent by the decision itself, and the hook runs once after it", async () => {
    const s = await seedApplicant(t);
    const { sent } = mail();
    let hooks = 0;
    const result = await decideCore({ db: t.db, now: () => NOW, adminId, afterCommit: () => { hooks += 1; } }, { applicationId: s.applicationId, versionNo: 1, decision: "approve", identityCheck: true });
    expect(result).toEqual({ ok: true });
    expect(hooks).toBe(1);
    expect(sent).toHaveLength(0);
    expect((await records())[0].status).toBe("queued");
  });

  it("a refused or rolled-back decision queues no record and never runs the hook", async () => {
    const s = await seedApplicant(t);
    let hooks = 0;
    const deps = { db: t.db, now: () => NOW, adminId, afterCommit: () => { hooks += 1; } };
    expect(await decideCore(deps, { applicationId: s.applicationId, versionNo: 1, decision: "approve", identityCheck: false })).toMatchObject({ ok: false });
    expect(await decideCore(deps, { applicationId: s.applicationId, versionNo: 9, decision: "approve", identityCheck: true })).toMatchObject({ ok: false });
    expect(hooks).toBe(0);
    expect(await records()).toHaveLength(0);
  });

  it("a hook that throws does not change the answer", async () => {
    const s = await seedApplicant(t);
    const result = await decideCore({ db: t.db, now: () => NOW, adminId, afterCommit: () => { throw new Error("schedule failed"); } }, { applicationId: s.applicationId, versionNo: 1, decision: "approve", identityCheck: true });
    expect(result).toEqual({ ok: true });
  });
});
