import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { applicationDocuments, applicationVersions, pendingUploads, professionalAccounts, professionalApplications, profiles, rateLimits, storageDeletions } from "@/lib/db/schema";
import { applyCore, type ApplyDeps, type ApplyResult } from "@/lib/onboarding/apply";
import { InMemoryDocumentStorage } from "@/lib/onboarding/storage";
import { uploadCore } from "@/lib/onboarding/uploads";
import type { AuthAdmin } from "@/lib/auth/sign-up";
import { createTestDb, type TestDb } from "../db/harness";

/**
 * The apply core (contracts/application-actions.md `submitApplication`): fake auth service, fake mailer, fake storage,
 * in-process database. Nothing here contacts Supabase.
 */
let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.close();
});

const T0 = new Date("2026-12-13T10:00:00Z");
const SECRET = "test-secret-not-real";
const jpg = () => Uint8Array.from([0xff, 0xd8, 0xff, 1, 2, 3, 4, 5]);

let storage: InMemoryDocumentStorage;
let createUser: Mock<AuthAdmin["createUser"]>;
let deleteUser: Mock<AuthAdmin["deleteUser"]>;
let queued: { to: string; token: string; locale: string }[];

beforeEach(async () => {
  storage = new InMemoryDocumentStorage();
  queued = [];
  await t.pg.exec("DELETE FROM auth.users");
  await t.pg.exec("DELETE FROM pending_uploads");
  await t.pg.exec("DELETE FROM storage_deletions");
  await t.db.delete(rateLimits);
});

function deps(over: Partial<ApplyDeps> = {}): ApplyDeps {
  createUser = vi.fn<AuthAdmin["createUser"]>(async (email) => ({ ok: true as const, id: await t.createAuthUser(email) }));
  deleteUser = vi.fn<AuthAdmin["deleteUser"]>(async (id) => {
    await t.pg.query("DELETE FROM auth.users WHERE id = $1", [id]);
  });
  const auth: AuthAdmin = { createUser, deleteUser };
  return {
    db: t.db,
    hmacSecret: SECRET,
    now: () => T0,
    originAddress: "203.0.113.5",
    auth,
    signedIn: false,
    queueConfirmation: (m) => queued.push(m),
    ...over,
  };
}

/** Uploads real files through the upload core, so the pending rows and the stored bytes are the real thing. */
async function uploads(applicationId: string, certificates = 1) {
  const send = async (kind: "identity" | "certificate") => {
    const r = await uploadCore({ db: t.db, storage, hmacSecret: SECRET, now: () => T0, originAddress: "198.51.100.7", account: null }, { bytes: jpg(), kind, applicationId });
    if (!r.ok) throw new Error(`upload failed: ${r.code}`);
    return r.uploadId;
  };
  const identityUploadId = await send("identity");
  const certificateUploadIds: string[] = [];
  for (let i = 0; i < certificates; i++) certificateUploadIds.push(await send("certificate"));
  return { identityUploadId, certificateUploadIds };
}

async function valid(over: Record<string, unknown> = {}, certificates = 1) {
  const applicationId = crypto.randomUUID();
  return {
    fullName: "Mona Ali",
    email: "mona@example.test",
    mobile: "01012345678",
    password: "Secret123",
    passwordConfirm: "Secret123",
    professionalType: "therapist",
    specialties: ["individual_therapy", "trauma_ptsd"],
    yearsOfExperience: "7",
    licenceNumber: "psy-12345",
    acceptTerms: "on",
    applicationId,
    ...(await uploads(applicationId, certificates)),
    locale: "en",
    ...over,
  };
}

async function counts() {
  const n = async (table: string) => (await t.pg.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;
  return { users: await n("auth.users"), profiles: await n("profiles"), applications: await n("professional_applications"), versions: await n("application_versions"), documents: await n("application_documents") };
}
const NOTHING = { users: 0, profiles: 0, applications: 0, versions: 0, documents: 0 };

const failed = (r: ApplyResult) => {
  if (r.ok) throw new Error("expected a failure");
  return r;
};

describe("a valid submission", () => {
  it("makes an applicant with one awaiting_email application, version 1, the documents and the terms time", async () => {
    const input = await valid({}, 2);
    const result = await applyCore(deps(), input);
    expect(result).toEqual({ ok: true, email: "mona@example.test" });

    const [profile] = await t.db.select().from(profiles);
    expect(profile.role).toBe("applicant");
    expect(profile.fullName).toBe("Mona Ali");
    expect(profile.mobile).toBe("+201012345678");
    expect(profile.termsAcceptedAt.getTime()).toBe(T0.getTime());
    expect(await t.db.select().from(professionalAccounts)).toHaveLength(0);

    const [application] = await t.db.select().from(professionalApplications);
    expect(application.id).toBe(input.applicationId);
    expect(application.accountId).toBe(profile.id);
    expect(application.status).toBe("awaiting_email");
    expect(application.professionalType).toBe("therapist");
    expect(application.currentVersion).toBe(1);
    expect(application.reviewableAt).toBeNull();

    const [version] = await t.db.select().from(applicationVersions);
    expect(version).toMatchObject({ versionNo: 1, fullName: "Mona Ali", yearsOfExperience: 7, specialtyCodes: ["individual_therapy", "trauma_ptsd"], licenceNumber: "PSY-12345" });
    expect(version.termsAcceptedAt.getTime()).toBe(T0.getTime());

    const documents = await t.db.select().from(applicationDocuments);
    expect(documents).toHaveLength(3);
    expect(documents.filter((d) => d.kind === "identity")).toHaveLength(1);
    expect(documents.every((d) => d.addedInVersion === 1 && d.removedInVersion === null && d.storagePath === `applications/${application.id}/${d.id}`)).toBe(true);
    expect(documents.every((d) => d.contentType === "image/jpeg")).toBe(true);
    // The files are the ones that were uploaded, and the pending rows are used up.
    expect(documents.every((d) => storage.files.has(d.storagePath))).toBe(true);
    expect((await t.db.select().from(pendingUploads)).every((p) => p.claimedAt !== null)).toBe(true);
  });

  it("queues one confirmation email and stores no licence number when none was typed", async () => {
    await applyCore(deps(), await valid({ licenceNumber: "" }));
    expect(queued).toHaveLength(1);
    expect(queued[0]).toMatchObject({ to: "mona@example.test", locale: "en" });
    expect((await t.db.select().from(applicationVersions))[0].licenceNumber).toBeNull();
  });

  it("accepts no certificates", async () => {
    expect((await applyCore(deps(), await valid({}, 0))).ok).toBe(true);
    expect((await t.db.select().from(applicationDocuments)).map((d) => d.kind)).toEqual(["identity"]);
  });
});

describe("what is refused", () => {
  it("refuses a type other than therapist", async () => {
    const r = failed(await applyCore(deps(), await valid({ professionalType: "psychiatrist" })));
    expect(r).toMatchObject({ code: "invalid", fieldErrors: { professionalType: "professionalType.invalid" } });
    expect(await counts()).toEqual(NOTHING);
  });

  it("refuses a free-text specialty and an empty or oversize list", async () => {
    for (const [list, code] of [
      [["individual_therapy", "my own invention"], "specialties.unknown"],
      [[], "specialties.required"],
      [["individual_therapy", "couples_therapy", "family_therapy", "child_adolescent_therapy", "addiction_treatment", "trauma_ptsd"], "specialties.tooMany"],
    ] as const) {
      const r = failed(await applyCore(deps(), await valid({ specialties: list })));
      expect(r).toMatchObject({ code: "invalid", fieldErrors: { specialties: code } });
    }
    expect(await counts()).toEqual(NOTHING);
  });

  it("refuses bad field values with the shared codes", async () => {
    const r = failed(await applyCore(deps(), await valid({ yearsOfExperience: "61", licenceNumber: "12", fullName: "A".repeat(101) + " B", acceptTerms: "" })));
    expect(r).toMatchObject({ code: "invalid", fieldErrors: { yearsOfExperience: "years.invalid", licenceNumber: "licence.invalid", fullName: "name.tooLong", acceptTerms: "terms.required" } });
    expect(await counts()).toEqual(NOTHING);
  });

  it("refuses a submission with no identity document, and one with an upload id that was never uploaded", async () => {
    const input = await valid();
    expect(failed(await applyCore(deps(), { ...input, identityUploadId: "" }))).toMatchObject({ fieldErrors: { identity: "file.required" } });
    const r = failed(await applyCore(deps(), { ...input, identityUploadId: crypto.randomUUID() }));
    expect(r).toMatchObject({ code: "invalid", fieldErrors: { identity: "file.required" } });
    expect(await counts()).toEqual(NOTHING);
  });

  it("refuses more than five certificates", async () => {
    const input = await valid({}, 1);
    const r = failed(await applyCore(deps(), { ...input, certificateUploadIds: Array.from({ length: 6 }, () => crypto.randomUUID()) }));
    expect(r).toMatchObject({ fieldErrors: { certificates: "certificates.tooMany" } });
  });

  it("uses an upload only once: a second submission with the same files creates nothing", async () => {
    const input = await valid();
    expect((await applyCore(deps(), input)).ok).toBe(true);
    const second = failed(await applyCore(deps(), { ...input, email: "other@example.test", mobile: "01099999999" }));
    expect(second).toMatchObject({ code: "invalid", fieldErrors: { identity: "file.required" } });
    expect((await counts()).applications).toBe(1);
  });

  it("ignores a submitted role, status or other extra fields", async () => {
    const result = await applyCore(deps(), await valid({ role: "professional", status: "approved", accountRole: "admin", isAdmin: true, decidedAt: "2020-01-01", currentVersion: 9 }));
    expect(result.ok).toBe(true);
    expect((await t.db.select().from(profiles))[0].role).toBe("applicant");
    const [application] = await t.db.select().from(professionalApplications);
    expect(application.status).toBe("awaiting_email");
    expect(application.currentVersion).toBe(1);
    expect(application.decidedAt).toBeNull();
  });

  it("refuses a request from a signed-in caller, whoever it is (a client cannot apply, FR-007)", async () => {
    const r = failed(await applyCore(deps({ signedIn: true }), await valid()));
    expect(r.code).toBe("apply.alreadySignedIn");
    expect(await counts()).toEqual(NOTHING);
  });
});

describe("clashes (the slice 002 behaviour)", () => {
  async function existingClient(email: string, mobile: string) {
    const id = await t.createAuthUser(email);
    await t.db.insert(profiles).values({ id, fullName: "Existing Person", email, mobile, role: "client", preferredLanguage: "ar", termsAcceptedAt: T0 });
  }

  it("an email already registered creates nothing and says so under the email field", async () => {
    await existingClient("mona@example.test", "+201011111111");
    const before = await counts();
    const r = failed(await applyCore(deps(), await valid()));
    expect(r).toEqual({ ok: false, code: "taken", fieldErrors: { email: "auth.emailTaken" } });
    expect(await counts()).toEqual(before);
    expect(createUser).not.toHaveBeenCalled();
    expect(queued).toHaveLength(0);
  });

  it("a mobile number already registered creates nothing and says so under the mobile field", async () => {
    await existingClient("someone@example.test", "+201012345678");
    const r = failed(await applyCore(deps(), await valid()));
    expect(r).toEqual({ ok: false, code: "taken", fieldErrors: { mobile: "auth.mobileTaken" } });
    expect((await counts()).applications).toBe(0);
  });

  it("an email only the auth service knows is also reported as registered, and the files stay usable", async () => {
    const input = await valid();
    const d = deps();
    const r = failed(await applyCore({ ...d, auth: { ...d.auth, createUser: async () => ({ ok: false, reason: "exists" }) } }, input));
    expect(r).toEqual({ ok: false, code: "taken", fieldErrors: { email: "auth.emailTaken" } });
    expect(await counts()).toEqual(NOTHING);
    // The person can correct the email and send again without choosing the files again.
    expect((await applyCore(deps(), { ...input, email: "new@example.test" })).ok).toBe(true);
  });
});

describe("a failure leaves nothing half-made (scenario 12)", () => {
  it("removes the new user and queues the files when saving fails", async () => {
    const input = await valid({}, 1);
    // Another account already holds this application id, so the insert in the transaction fails.
    const other = await t.createAuthUser("holder@example.test");
    await t.db.insert(profiles).values({ id: other, fullName: "Holder", email: "holder@example.test", mobile: "+201055555555", role: "applicant", preferredLanguage: "ar", termsAcceptedAt: T0 });
    await t.db.insert(professionalApplications).values({ id: input.applicationId, accountId: other, professionalType: "therapist", status: "rejected" });
    const before = await counts();

    const r = failed(await applyCore(deps(), input));
    expect(r.code).toBe("auth.genericError");
    expect(deleteUser).toHaveBeenCalledTimes(1);
    expect(await counts()).toEqual(before);
    expect(queued).toHaveLength(0);
    const queuedPaths = (await t.db.select().from(storageDeletions)).map((d) => d.storagePath).sort();
    const expected = [...input.certificateUploadIds, input.identityUploadId].map((id) => `applications/${input.applicationId}/${id}`).sort();
    expect(queuedPaths).toEqual(expected);
  });

  it("removes the user, the rows and queues the files when the email step fails after saving", async () => {
    const input = await valid({}, 1);
    const r = failed(
      await applyCore(
        deps({
          queueConfirmation: () => {
            throw new Error("mailer down");
          },
        }),
        input,
      ),
    );
    expect(r.code).toBe("auth.genericError");
    expect(deleteUser).toHaveBeenCalledTimes(1);
    expect(await counts()).toEqual(NOTHING);
    // Deleting the user removed the application and its document rows, and the trigger queued each stored file.
    expect(await t.db.select().from(storageDeletions)).toHaveLength(2);
  });

  it("removes nothing it did not make: the user of a failed create is not deleted", async () => {
    const d = deps();
    const r = failed(await applyCore({ ...d, auth: { ...d.auth, createUser: async () => ({ ok: false, reason: "failed" }) } }, await valid()));
    expect(r.code).toBe("auth.genericError");
    expect(deleteUser).not.toHaveBeenCalled();
    expect(await counts()).toEqual(NOTHING);
  });
});

describe("the document rows keep their upload id", () => {
  it("the document id is the upload id (it is also the end of the storage path)", async () => {
    const input = await valid();
    await applyCore(deps(), input);
    const ids = (await t.db.select().from(applicationDocuments)).map((d) => d.id).sort();
    expect(ids).toEqual([input.identityUploadId, ...input.certificateUploadIds].sort());
    const [row] = await t.db.select().from(applicationDocuments).where(eq(applicationDocuments.id, input.identityUploadId));
    expect(row.kind).toBe("identity");
  });
});
