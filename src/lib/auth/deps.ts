import "server-only";
import { after } from "next/server";
import { db } from "@/lib/db/client";
import { getEnv } from "@/lib/env";
import { confirmEmailLink, resetPasswordLink } from "@/lib/email/links";
import { sendEmail } from "@/lib/email/send";
import { confirmEmailMessage, passwordChangedMessage, resetPasswordMessage } from "@/lib/email/templates";
import { sql } from "drizzle-orm";
import { logError } from "@/lib/log";
import { makeReviewable } from "@/lib/onboarding/applications-repo";
import { scheduleNotifications } from "@/lib/onboarding/schedule";
import { now } from "./clock";
import type { ConfirmDeps } from "./confirm-email";
import type { ResetAuth, ResetDeps } from "./password-reset";
import { requestOrigin } from "./request-origin";
import type { SignInDeps } from "./sign-in";
import type { AuthAdmin, SignUpDeps } from "./sign-up";
import { adminClient, signInWithPassword } from "./supabase";

/**
 * The real dependencies the cores are given: the database, the Supabase admin client and the mailer. This is the
 * only file that joins them, so the cores stay testable with fakes. Server-only.
 */

export function authAdmin(): AuthAdmin & ConfirmDeps["auth"] {
  const admin = adminClient();
  return {
    async createUser(email, password) {
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: false });
      if (error || !data.user) {
        if (error?.code === "email_exists") return { ok: false, reason: "exists" };
        logError("auth_create_user_failed", error, { status: error?.status });
        return { ok: false, reason: "failed" };
      }
      return { ok: true, id: data.user.id };
    },
    async deleteUser(id) {
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) logError("auth_delete_user_failed", error);
    },
    async isConfirmed(id) {
      const { data } = await admin.auth.admin.getUserById(id);
      return Boolean(data.user?.email_confirmed_at);
    },
    async confirmEmail(id) {
      const { error } = await admin.auth.admin.updateUserById(id, { email_confirm: true });
      if (error) logError("auth_confirm_email_failed", error);
      return !error;
    },
  };
}

/** Sends the confirmation email after the response, so timing never shows whether an account exists. */
export function queueConfirmation(message: { to: string; token: string; locale: "ar" | "en" }): void {
  const baseUrl = getEnv().APP_BASE_URL;
  after(async () => {
    const email = await confirmEmailMessage({ to: message.to, locale: message.locale, link: confirmEmailLink(baseUrl, message.locale, message.token) });
    await sendEmail(email);
  });
}

export async function signUpDeps(): Promise<SignUpDeps> {
  return {
    db: db(),
    hmacSecret: getEnv().RATE_LIMIT_HMAC_SECRET,
    now,
    originAddress: await requestOrigin(),
    auth: authAdmin(),
    queueConfirmation,
  };
}

export function confirmDeps(): ConfirmDeps {
  return {
    db: db(),
    hmacSecret: getEnv().RATE_LIMIT_HMAC_SECRET,
    now,
    auth: authAdmin(),
    queueConfirmation,
    // A professional application becomes reviewable once its email is confirmed. Nothing happens for any other account.
    afterConfirmed: async (accountId) => {
      // The "application waiting" record was written in the same transaction; the email goes out after the response.
      if (await makeReviewable(db(), accountId, now())) scheduleNotifications();
    },
  };
}

/** Sign-in: the database, the limits and the password check at Supabase. Cookies are written only on `commit`. */
export async function signInDeps(): Promise<SignInDeps> {
  return {
    db: db(),
    hmacSecret: getEnv().RATE_LIMIT_HMAC_SECRET,
    now,
    originAddress: await requestOrigin(),
    auth: { signIn: signInWithPassword },
  };
}

/** Reset: sets the password and confirms the email in one call, which also ends the person's Supabase sessions (research R-07 b). */
function resetAuth(): ResetAuth {
  const admin = adminClient();
  return {
    async setPasswordAndConfirm(id, password) {
      const { error } = await admin.auth.admin.updateUserById(id, { password, email_confirm: true });
      if (error) logError("auth_set_password_failed", error, { status: error.status });
      return !error;
    },
    async endAllSessions(id) {
      // Belt and braces (R-07 c): the call above already removes them; this makes sure none is left. A failure here is logged only.
      // The local test harness has only the approved auth.users identity table, never hosted auth.sessions.
      if (getEnv().SAKINAH_TEST_MODE) return;
      try {
        await db().execute(sql`delete from auth.sessions where user_id = ${id}`);
      } catch (error) {
        logError("auth_end_sessions_failed", error);
      }
    },
  };
}

/** Sends the reset email after the response, so timing never shows whether an account exists. */
function queueReset(message: { to: string; token: string; locale: "ar" | "en" }): void {
  const baseUrl = getEnv().APP_BASE_URL;
  after(async () => {
    await sendEmail(await resetPasswordMessage({ to: message.to, locale: message.locale, link: resetPasswordLink(baseUrl, message.locale, message.token) }));
  });
}

function queueChanged(message: { to: string; locale: "ar" | "en" }): void {
  after(async () => {
    await sendEmail(await passwordChangedMessage(message));
  });
}

export async function resetDeps(): Promise<ResetDeps> {
  return {
    db: db(),
    hmacSecret: getEnv().RATE_LIMIT_HMAC_SECRET,
    now,
    originAddress: await requestOrigin(),
    auth: resetAuth(),
    queueReset,
    queueChanged,
  };
}
