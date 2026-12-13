import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { applicationDocuments, professionalApplications } from "@/lib/db/schema";
import { loadApplicationView } from "@/lib/onboarding/application-page";
import { createTestDb, type TestDb } from "../db/harness";
import { resetOnboarding, seedApplicant, seedDecision, T0 } from "./seed";

/** The data behind the /application page (US3): which panel an account sees, chosen from its latest application. */
let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetOnboarding(t);
});

const LATER = new Date("2026-12-14T09:00:00Z");

describe("each status gives the right panel", () => {
  it("under review: the under-review panel with the date received, the type and the current documents", async () => {
    const s = await seedApplicant(t, { status: "under_review", certificates: 2 });
    const view = await loadApplicationView(t.db, { id: s.accountId, role: "applicant" }, LATER);
    expect(view.panel).toBe("under_review");
    expect(view.professionalType).toBe("therapist");
    expect(view.receivedAt?.toISOString()).toBe(T0.toISOString());
    expect(view.message).toBeNull();
    expect(view.documents.map((d) => d.kind)).toEqual(["identity", "certificate", "certificate"]);
    expect(view.applicationId).toBe(s.applicationId);
  });

  it("needs more information: the admin's message from the decision on the current version, and the details to edit", async () => {
    const s = await seedApplicant(t, { status: "needs_info" });
    await seedDecision(t, s.applicationId!, "needs_info", "Please send a clearer scan of the identity document.");
    const view = await loadApplicationView(t.db, { id: s.accountId, role: "applicant" }, LATER);
    expect(view.panel).toBe("needs_info");
    expect(view.message).toBe("Please send a clearer scan of the identity document.");
    expect(view.details).toMatchObject({ fullName: "Mona Ali", yearsOfExperience: 7, specialtyCodes: ["individual_therapy", "trauma_ptsd"], licenceNumber: "PSY-12345" });
  });

  it("rejected: the reason and the reapply panel", async () => {
    const s = await seedApplicant(t, { role: "rejected", status: "rejected" });
    await seedDecision(t, s.applicationId!, "reject", "The licence could not be verified.");
    const view = await loadApplicationView(t.db, { id: s.accountId, role: "rejected" }, LATER);
    expect(view.panel).toBe("rejected");
    expect(view.message).toBe("The licence could not be verified.");
  });

  it("only current documents are listed: a replaced one is left out", async () => {
    const s = await seedApplicant(t, { status: "under_review", certificates: 2 });
    await t.db.update(applicationDocuments).set({ removedInVersion: 2 }).where(eq(applicationDocuments.id, s.documentIds.certificates[0]));
    const view = await loadApplicationView(t.db, { id: s.accountId, role: "applicant" }, LATER);
    expect(view.documents.map((d) => d.id).sort()).toEqual([s.documentIds.identity, s.documentIds.certificates[1]].sort());
  });

  it("an earlier rejection does not show on a newer application", async () => {
    const s = await seedApplicant(t, { role: "rejected", status: "rejected" });
    await seedDecision(t, s.applicationId!, "reject", "Old reason that must not show.");
    await t.db.update(professionalApplications).set({ createdAt: new Date("2026-12-01T00:00:00Z") }).where(eq(professionalApplications.id, s.applicationId!));
    const newer = crypto.randomUUID();
    await t.db.insert(professionalApplications).values({ id: newer, accountId: s.accountId, professionalType: "therapist", status: "under_review", currentVersion: 1, reviewableAt: T0, createdAt: T0 });
    const view = await loadApplicationView(t.db, { id: s.accountId, role: "applicant" }, LATER);
    expect(view.panel).toBe("under_review");
    expect(view.message).toBeNull();
    expect(view.applicationId).toBe(newer);
  });
});

describe("never an error or a blank", () => {
  it("an account with no application row gets the neutral under-review text", async () => {
    const s = await seedApplicant(t, { status: null });
    const view = await loadApplicationView(t.db, { id: s.accountId, role: "applicant" }, LATER);
    expect(view.panel).toBe("under_review");
    expect(view.applicationId).toBeNull();
    expect(view.professionalType).toBeNull();
    expect(view.documents).toEqual([]);
    expect(view.details).toBeNull();
  });

  it("a rejected account with no application row also gets the neutral text, not the reapply panel", async () => {
    const s = await seedApplicant(t, { role: "rejected", status: null });
    const view = await loadApplicationView(t.db, { id: s.accountId, role: "rejected" }, LATER);
    expect(view.panel).toBe("under_review");
  });

  it("a needs-info application with no decision row still shows the panel, with no message", async () => {
    const s = await seedApplicant(t, { status: "needs_info" });
    const view = await loadApplicationView(t.db, { id: s.accountId, role: "applicant" }, LATER);
    expect(view.panel).toBe("needs_info");
    expect(view.message).toBeNull();
  });
});

describe("awaiting_email self-heals (research R-08)", () => {
  it("makes the application reviewable once, shows under review, and a second visit changes nothing", async () => {
    const s = await seedApplicant(t, { status: "awaiting_email" });
    const first = await loadApplicationView(t.db, { id: s.accountId, role: "applicant" }, LATER);
    expect(first.panel).toBe("under_review");
    expect(first.healed).toBe(true);
    const [row] = await t.db.select().from(professionalApplications).where(eq(professionalApplications.id, s.applicationId!));
    expect(row.status).toBe("under_review");
    expect(row.reviewableAt?.toISOString()).toBe(LATER.toISOString());

    const second = await loadApplicationView(t.db, { id: s.accountId, role: "applicant" }, new Date("2026-12-15T00:00:00Z"));
    expect(second.healed).toBe(false);
    const [again] = await t.db.select().from(professionalApplications).where(eq(professionalApplications.id, s.applicationId!));
    expect(again.reviewableAt?.toISOString()).toBe(LATER.toISOString());
  });
});
