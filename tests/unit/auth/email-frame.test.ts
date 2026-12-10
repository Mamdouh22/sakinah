import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderEmail, renderFrame } from "@/lib/email/templates";
import { sendToDevFile } from "@/lib/email/transports/dev-file";

const LINK = "http://localhost:3000/en/confirm-email?token=dGVzdC10b2tlbi1ub3QtcmVhbA";
const AR_LINK = "http://localhost:3000/confirm-email?token=dGVzdC10b2tlbi1ub3QtcmVhbA";

const spec = { subjectKey: "confirm.subject", bodyKey: "confirm.body", buttonKey: "confirm.button", validityKey: "confirm.validity" };

describe("the email frame (G39)", () => {
  it("has no hex colour in the templates folder (colours come from src/theme/tokens.ts)", () => {
    const walk = (dir: string, out: string[] = []): string[] => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full, out);
        else out.push(full);
      }
      return out;
    };
    const files = walk(join(process.cwd(), "src", "lib", "email"));
    expect(files.length).toBeGreaterThanOrEqual(5);
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      expect(text, file).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(text, file).not.toMatch(/\b(?:rgba?|hsla?)\(/);
    }
  });

  it("Arabic emails are right to left and English emails left to right", async () => {
    const ar = await renderEmail("ar", { ...spec, link: AR_LINK });
    const en = await renderEmail("en", { ...spec, link: LINK });
    expect(ar.html).toContain('<html lang="ar" dir="rtl">');
    expect(ar.html.match(/dir="rtl"/g)!.length).toBeGreaterThanOrEqual(3);
    expect(ar.html).not.toContain('dir="ltr"');
    expect(en.html).toContain('<html lang="en" dir="ltr">');
    expect(en.html).not.toContain('dir="rtl"');
  });

  it("uses the translated text of each language", async () => {
    const ar = await renderEmail("ar", { ...spec, link: AR_LINK });
    const en = await renderEmail("en", { ...spec, link: LINK });
    expect(en.subject).toBe("Confirm your email for Sakinah");
    expect(ar.subject).toBe("تأكيد البريد الإلكتروني في سكينة");
    expect(en.html).toContain("The link works for 24 hours.");
    expect(ar.html).toContain("الرابط صالح لمدة 24 ساعة.");
    expect(en.html).toContain("[support contact]"); // until the contact details are supplied
    expect(ar.html).toContain("[وسيلة التواصل مع الدعم]");
  });

  it("the plain-text part holds the full link, and the HTML has a button and a visible text link", async () => {
    const en = await renderEmail("en", { ...spec, link: LINK });
    expect(en.text).toContain(LINK);
    expect(en.text.split("\n").filter((l) => l === LINK)).toHaveLength(1);
    expect(en.html.match(new RegExp(LINK.replace(/[?.]/g, "\\$&"), "g"))!.length).toBeGreaterThanOrEqual(2); // button and fallback link
    expect(en.html).toContain("min-height:44px");
  });

  it("uses the token colours and the 560 width", async () => {
    const en = await renderEmail("en", { ...spec, link: LINK });
    expect(en.html).toContain("max-width:560px");
    expect(en.html).toContain("#3f5e4d"); // the primary colour, taken from tokens.ts
  });

  it("has no link or button when none is given (the password changed notice)", async () => {
    const changed = await renderEmail("en", { subjectKey: "changed.subject", bodyKey: "changed.body" });
    expect(changed.html).not.toContain("<a ");
    expect(changed.text).not.toContain("http");
    expect(changed.html).toContain("The password for this account was changed.");
  });

  it("escapes everything it is given", () => {
    const out = renderFrame({
      locale: "en",
      appName: "A<b>",
      subject: "S & S",
      body: '<script>alert("x")</script>',
      button: { label: "Go", link: 'http://localhost/?a="1"&b=<2>' },
      linkFallback: "f",
      notRequested: "n",
      support: "s",
    });
    expect(out.html).not.toContain("<script>");
    expect(out.html).not.toContain("<b>");
    expect(out.html).toContain("&lt;script&gt;");
    expect(out.html).toContain("&quot;1&quot;");
  });

  it("never shows a password or a mobile number", async () => {
    for (const locale of ["ar", "en"] as const) {
      for (const [subjectKey, bodyKey, buttonKey, validityKey, link] of [
        ["confirm.subject", "confirm.body", "confirm.button", "confirm.validity", LINK],
        ["reset.subject", "reset.body", "reset.button", "reset.validity", LINK],
        ["changed.subject", "changed.body", undefined, undefined, undefined],
      ] as const) {
        const mail = await renderEmail(locale, { subjectKey, bodyKey, buttonKey, validityKey, link });
        const all = `${mail.subject}\n${mail.html}\n${mail.text}`;
        expect(all).not.toMatch(/\+?20?1[0125]\d{8}/);
        expect(all).not.toMatch(/\d{9,}/);
        expect(all).not.toMatch(/\{[a-z]+\}/); // no unfilled slot
      }
    }
  });
});

describe("dev-file transport", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "sakinah-mail-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it("writes one JSON file per message, ordered by time", async () => {
    const a = await sendToDevFile({ to: "a@example.test", subject: "one", html: "<p>1</p>", text: "1" }, dir);
    const b = await sendToDevFile({ to: "b@example.test", subject: "two", html: "<p>2</p>", text: "2" }, dir);
    const files = (await readdir(dir)).sort();
    expect(files).toEqual([a, b].sort());
    const first = JSON.parse(await readFile(join(dir, a), "utf8"));
    expect(first).toMatchObject({ to: "a@example.test", subject: "one", text: "1" });
    expect(typeof first.createdAt).toBe("string");
  });
});
