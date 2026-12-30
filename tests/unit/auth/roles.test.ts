import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { signUpCore, type SignUpDeps } from "@/lib/auth/sign-up";
import { createTestDb } from "../db/harness";
import { profiles } from "@/lib/db/schema";

/**
 * Roles are never self-assigned (tasks.md T080, research R-10, FR-006, FR-007, FR-031): the sign-up core ignores any
 * submitted role, no form has a role input, and nothing under src/ can create an admin.
 */
const root = process.cwd();

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(tsx?|mjs|js|jsx)$/.test(name)) out.push(full);
  }
  return out;
}
const rel = (file: string) => relative(root, file).split("\\").join("/");
const srcFiles = () => walk(join(root, "src")).map((file) => ({ path: rel(file), text: readFileSync(file, "utf8") }));
function readsAccountRole(text: string) {
  const withoutAria = text.replace(/(<[A-Za-z][^>]*?)\brole\s*=\s*["'](?:status|alert)["']/g, "$1");
  return /\brole\b\s*[:=]|formData\.get\(\s*["'](?:role|isAdmin)/i.test(withoutAria);
}

describe("sign-up cannot assign a role", () => {
  it("creates a client whatever role-like fields are submitted", async () => {
    const t = await createTestDb();
    try {
      for (const extra of [
        { role: "admin" },
        { role: "professional" },
        { isAdmin: true },
        { is_admin: "true" },
        { admin: "1" },
        { account_role: "admin", userType: "admin", roles: ["admin"], "profiles.role": "admin" },
      ]) {
        const deps: SignUpDeps = {
          db: t.db,
          hmacSecret: "test-secret-not-real",
          now: () => new Date("2026-12-11T10:00:00Z"),
          originAddress: `203.0.113.${Math.floor(Math.random() * 200) + 1}`,
          auth: {
            createUser: async (email) => ({ ok: true, id: await t.createAuthUser(email) }),
            deleteUser: async () => {},
          },
          queueConfirmation: vi.fn(),
        };
        const email = `person${Object.keys(extra)[0].replace(/\W/g, "")}${Math.floor(Math.random() * 1e6)}@example.test`;
        const mobile = `010${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
        const result = await signUpCore(deps, {
          fullName: "Mona Ali",
          email,
          mobile,
          password: "Secret123",
          passwordConfirm: "Secret123",
          acceptTerms: "on",
          locale: "en",
          ...extra,
        });
        expect(result.ok, JSON.stringify(Object.keys(extra))).toBe(true);
      }
      const all = await t.db.select().from(profiles);
      expect(all.length).toBe(6);
      expect(all.every((p) => p.role === "client")).toBe(true);
    } finally {
      await t.close();
    }
  });
});

describe("no form can send a role", () => {
  it("distinguishes static ARIA status/alert attributes from account-role payloads", () => {
    for (const text of ['<p role="status">Neutral confirmation</p>', '<div role="alert">Error</div>']) expect(readsAccountRole(text)).toBe(false);
    for (const text of ['const payload = { role: "admin" }', 'role = "professional"', 'formData.get("role")', '<input name="role" role="admin" />']) expect(readsAccountRole(text)).toBe(true);
  });
  it("has no input, select or hidden field named or labelled as a role in src/components or src/app", () => {
    const offenders: string[] = [];
    for (const { path, text } of srcFiles()) {
      if (!/\.tsx$/.test(path)) continue;
      // name="role", name={"role"}, id="role", and spellings that mean the same thing.
      if (/\b(?:name|id)\s*=\s*\{?\s*["'`](?:role|isAdmin|is_admin|admin|accountRole|account_role|userType|user_type)["'`]/i.test(text)) offenders.push(path);
      // A hidden input that carries a role value.
      if (/type\s*=\s*["']hidden["'][^>]*(?:role|admin)/i.test(text)) offenders.push(path);
    }
    expect(offenders).toEqual([]);
  });

  it("has no form component that reads or sends a role field", () => {
    const forms = srcFiles().filter((f) => f.path.startsWith("src/components/auth/"));
    expect(forms.length).toBeGreaterThan(5);
    const offenders = forms.filter((f) => readsAccountRole(f.text)).map((f) => f.path);
    // SignInForm uses the word for the landing area only; none may build or send a role value.
    expect(offenders.filter((p) => !p.endsWith("SignInForm.tsx"))).toEqual([]);
  });

  it("reads only named fields in the sign-up action (no spreading of the submitted form)", () => {
    const actions = readFileSync(join(root, "src/lib/auth/actions.ts"), "utf8");
    expect(actions).not.toMatch(/Object\.fromEntries\(\s*formData/);
    expect(actions).not.toMatch(/\.\.\.\s*input\b[^)]*role/i);
  });
});

describe("nothing under src/ can create an admin (R-10)", () => {
  it("does not mention the admin script or its core", () => {
    const hits = srcFiles().filter((f) => /create-admin|createAdmin|admin:create|createConfirmedUser/.test(f.text)).map((f) => f.path);
    expect(hits).toEqual([]);
  });

  it("does not import anything from scripts/", () => {
    const hits = srcFiles().filter((f) => /from\s+["'][^"']*\/scripts\//.test(f.text) || /from\s+["']scripts\//.test(f.text)).map((f) => f.path);
    expect(hits).toEqual([]);
  });

  // Slice 003 amendment: the only files that may write a role, listed by name, each with the one value it may write.
  // The apply, reapply and review files are named here before they exist (Stages 3 to 5); a file not on this list
  // that writes a profile fails the test. `create-admin` lives in scripts/, outside src/, and is covered above.
  const ROLE_WRITERS: Record<string, string> = {
    "src/lib/auth/accounts.ts": "client", // sign-up
    "src/lib/onboarding/applications-repo.ts": "applicant|professional|rejected", // apply and reapply cores, approve, reject
  };

  it("writes a profile only in the files listed by name, each with its allowed role values", () => {
    const writers = srcFiles().filter((f) => /(?:insert|update|upsert)\(\s*profiles\s*\)|into\s+(?:public\.)?profiles\b/i.test(f.text));
    expect(writers.length).toBeGreaterThan(0);
    for (const file of writers) {
      const allowed = ROLE_WRITERS[file.path];
      expect(allowed, `${file.path} writes a profile but is not on the list`).toBeDefined();
      const roleLines = file.text.split("\n").filter((line) => /\brole\s*:/.test(line));
      for (const line of roleLines) expect(line).toMatch(new RegExp(`role:\\s*"(?:${allowed})"`));
    }
  });

  it("sign-up hard-codes the client role", () => {
    const text = readFileSync(join(root, "src/lib/auth/accounts.ts"), "utf8");
    const roleLines = text.split("\n").filter((line) => /\brole\s*:/.test(line));
    expect(roleLines.length).toBeGreaterThan(0);
    for (const line of roleLines) expect(line).toMatch(/role:\s*"client"/);
  });

  it("never writes the value admin to profiles.role, in any spelling", () => {
    const hits = srcFiles()
      .filter(
        (f) =>
          /\brole\s*[:=]\s*["'`]admin["'`]/.test(f.text) ||
          // Slice 003 Stage 4: the one file that moves an existing account between roles (reapply, and later approve and reject)
          // may use .set({ role: ... }). The value allowed there is held by the test above, and the function by roles-written-once.
          (f.path !== "src/lib/onboarding/applications-repo.ts" && /\.set\(\s*\{[^}]*role\s*:/.test(f.text)) ||
          /set\s+role\s*=/i.test(f.text) ||
          /'admin'::account_role/i.test(f.text) ||
          /values\([^)]*["']admin["']/.test(f.text),
      )
      .map((f) => f.path);
    expect(hits).toEqual([]);
  });

  it("never creates an already-confirmed user in src/ (only the owner script does; confirming a user later by token is fine)", () => {
    const hits = srcFiles().filter((f) => /createUser\(\s*\{[^}]*email_confirm\s*:\s*true/.test(f.text)).map((f) => f.path);
    expect(hits).toEqual([]);
  });
});
