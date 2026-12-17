import { describe, expect, it } from "vitest";
import { applicationEmailMessage, type ApplicationEmailEvent } from "@/lib/email/templates";

/**
 * The four slice 003 emails (contracts/email-messages.md "Never inside any email"). The builder takes only the address,
 * the language, the base address and the admin's own text, so a password, a document link, a licence number, an identity
 * number, a mobile number or the applicant's name has no way in. This test proves it with a fixture that holds all of
 * them: they exist in the world around the email, and none is found in any of the eight (4 events x 2 languages) outputs.
 */
const FIXTURE = {
  password: "Sup3r-Secret-Pass",
  documentLink: "https://sakinah.test/api/documents/6f1c2a52-0000-4000-8000-000000000001",
  licence: "PSY-12345",
  identity: "29001011234567",
  mobile: "+201012345678",
  name: "Mona Ali",
};

const EVENTS: ApplicationEmailEvent[] = ["application_ready", "application_approved", "application_needs_info", "application_rejected"];
const REASON = "Please send a clearer scan of the identity document.";

async function build(event: ApplicationEmailEvent, locale: "ar" | "en") {
  const to = event === "application_ready" ? "admin@example.test" : "person@example.test";
  return applicationEmailMessage({ event, to, locale, baseUrl: "https://sakinah.test/", text: event === "application_needs_info" || event === "application_rejected" ? REASON : null });
}

describe("what is never inside an email", () => {
  it.each(EVENTS.flatMap((event) => (["ar", "en"] as const).map((locale) => [event, locale] as const)))("%s in %s", async (event, locale) => {
    const message = await build(event, locale);
    const everything = `${message.subject}\n${message.html}\n${message.text}`;
    for (const value of Object.values(FIXTURE)) expect(everything).not.toContain(value);
    expect(everything).not.toContain("/api/documents");
  });
});

describe("contents", () => {
  it("the reason is quoted as written, escaped, in the quoted block", async () => {
    const message = await applicationEmailMessage({ event: "application_rejected", to: "p@example.test", locale: "en", baseUrl: "https://sakinah.test", text: `<b>Not clear</b> & "bad" ${REASON}` });
    expect(message.html).toContain("&lt;b&gt;Not clear&lt;/b&gt; &amp; &quot;bad&quot;");
    expect(message.html).not.toContain("<b>Not clear</b>");
    expect(message.text).toContain(`<b>Not clear</b> & "bad" ${REASON}`);
    expect(message.text).toContain("Reason:");
  });

  it("the needs-info email shows the message under its label, with the update link", async () => {
    const en = await build("application_needs_info", "en");
    expect(en.text).toContain("Message from the review team:");
    expect(en.text).toContain(REASON);
    expect(en.text).toContain("https://sakinah.test/en/application/update");
    const ar = await build("application_needs_info", "ar");
    expect(ar.text).toContain("رسالة من فريق المراجعة:");
    expect(ar.text).toContain("https://sakinah.test/application/update");
    expect(ar.html).toContain('dir="rtl"');
  });

  it("the approved and waiting emails have no quoted block even if text were passed", async () => {
    const approved = await applicationEmailMessage({ event: "application_approved", to: "p@example.test", locale: "en", baseUrl: "https://sakinah.test", text: REASON });
    expect(approved.text).not.toContain(REASON);
  });

  it("uses Western digits and never promises two working days", async () => {
    for (const event of EVENTS) {
      for (const locale of ["ar", "en"] as const) {
        const message = await build(event, locale);
        const everything = `${message.subject}${message.text}`;
        expect(everything).not.toMatch(/[٠-٩۰-۹]/);
        expect(everything.toLowerCase()).not.toContain("two working days");
        expect(everything).not.toContain("يومي عمل");
      }
    }
  });

  it("the admin email carries no name and goes to the applications screen", async () => {
    const message = await build("application_ready", "ar");
    expect(message.text).toContain("https://sakinah.test/admin/applications");
    expect(message.subject).toBe("يوجد طلب انضمام بانتظار المراجعة");
  });

  it("there is no date or time in these emails, so nothing can drift from Africa/Cairo", async () => {
    for (const event of EVENTS) expect((await build(event, "en")).text).not.toMatch(/\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}:\d{2}\b/);
  });
});
