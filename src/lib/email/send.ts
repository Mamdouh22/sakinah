import "server-only";
import { getEnv } from "@/lib/env";
import { logError } from "@/lib/log";
import { sendToDevFile } from "./transports/dev-file";
import { sendWithResend } from "./transports/resend";
import type { EmailMessage } from "./types";

/**
 * The one way to send an email. The transport comes from EMAIL_TRANSPORT: `dev-file` (a file in .dev-mail/) or
 * `resend`. Callers run it after the response (`after()`), so timing never shows whether an account exists.
 * A failure is logged by name only, without the address or the link, and reported as `false`: the person can use
 * the resend control (contracts/email-messages.md).
 */
export async function sendEmail(message: EmailMessage): Promise<boolean> {
  const env = getEnv();
  try {
    if (env.EMAIL_TRANSPORT === "resend") {
      await sendWithResend(message, { apiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM });
    } else {
      await sendToDevFile(message, env.SAKINAH_TEST_MODE ? env.SAKINAH_TEST_MAILBOX_DIRECTORY : undefined);
    }
    return true;
  } catch (error) {
    logError("email_send_failed", error, { transport: env.EMAIL_TRANSPORT });
    return false;
  }
}
