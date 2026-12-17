import "server-only";
import { after } from "next/server";
import { now } from "@/lib/auth/clock";
import { db } from "@/lib/db/client";
import { sendEmail } from "@/lib/email/send";
import { getEnv } from "@/lib/env";
import { sendQueuedNotifications } from "./notifications";

/**
 * Sends the queued emails after the response (stage 6). Called once a change has committed; the records were written
 * inside that change's transaction. A failure is recorded on the record and never reaches the person.
 */
export function scheduleNotifications(): void {
  const env = getEnv();
  after(async () => {
    await sendQueuedNotifications({ db: db(), now, send: sendEmail, baseUrl: env.APP_BASE_URL, adminEmail: env.ADMIN_NOTIFICATION_EMAIL });
  });
}
