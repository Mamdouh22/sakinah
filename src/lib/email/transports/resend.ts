import { Resend } from "resend";
import type { EmailMessage } from "../types";

/** Sends through Resend from `from` (EMAIL_FROM). Throws a plain error with no address and no link in it. */
export async function sendWithResend(message: EmailMessage, options: { apiKey: string; from: string }): Promise<void> {
  const resend = new Resend(options.apiKey);
  const { error } = await resend.emails.send({
    from: options.from,
    to: message.to,
    subject: message.subject,
    html: message.html,
    text: message.text,
  });
  if (error) {
    const failure = new Error("The email service refused the message.");
    failure.name = "EmailSendError";
    throw failure;
  }
}
