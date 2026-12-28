import type { APIRequestContext } from "@playwright/test";
import type { EmailMessage } from "../../../src/lib/email/types";

/**
 * Reads the latest message for an address from the development mailbox route (`GET /api/dev/mailbox?to=`,
 * contracts/email-messages.md). The route is built in task T047; it answers 404 when there is no message for the
 * address, and 404 in production. The answer is one message: { to, subject, html, text, createdAt }.
 */

export type MailboxMessage = EmailMessage & { createdAt: string };

/** The latest message for the address, or null when there is none yet. */
export async function latestMessage(request: APIRequestContext, to: string): Promise<MailboxMessage | null> {
  const response = await request.get(`/api/dev/mailbox?to=${encodeURIComponent(to)}`);
  if (response.status() === 404) return null;
  if (!response.ok()) throw new Error(`The dev mailbox answered ${response.status()}.`);
  return (await response.json()) as MailboxMessage;
}

/** Waits for a message to arrive (sending happens after the response, so it can be a moment late). */
export async function waitForMessage(
  request: APIRequestContext,
  to: string,
  options: { after?: string; timeoutMs?: number } = {},
): Promise<MailboxMessage> {
  const deadline = Date.now() + (options.timeoutMs ?? 10_000);
  for (;;) {
    const message = await latestMessage(request, to);
    if (message && (!options.after || message.createdAt > options.after)) return message;
    if (Date.now() > deadline) throw new Error("No new email reached the dev mailbox in time.");
    await new Promise((done) => setTimeout(done, 250));
  }
}

/** The first link in the plain-text copy of the message (it shows the full link). */
export function linkIn(message: Pick<EmailMessage, "text">): string {
  const match = message.text.match(/https?:\/\/[^\s<>"']+/);
  if (!match) throw new Error("The email has no link.");
  return match[0];
}

/**
 * How many messages in the dev mailbox folder are for this address with this exact subject. Read from the folder the dev
 * transport writes to (`.dev-mail/`), because the mailbox route answers with the latest message only. Used to prove
 * "exactly one email per event" (slice 003, FR-030).
 */
export async function countMessages(to: string, subject: string): Promise<number> {
  const { readDevMail } = await import("../../../src/lib/email/transports/dev-file");
  return (await readDevMail(process.env.SAKINAH_TEST_MAILBOX_DIRECTORY || undefined)).filter((m) => m.to.toLowerCase() === to.toLowerCase() && m.subject === subject).length;
}
