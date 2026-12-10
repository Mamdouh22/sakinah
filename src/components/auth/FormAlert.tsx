"use client";

import { useTranslations } from "next-intl";
import { Alert, type AlertLink, type AlertTone } from "@/components/ui/Alert";
import { waitLabel } from "@/lib/rate-limit/wait";

export type FormAlertState =
  | "paused"
  | "unconfirmed"
  | "alreadyRegistered"
  | "linkInvalid"
  | "sessionEnded"
  | "passwordSaved"
  | "emailConfirmed"
  | "checkEmail";

type Props = {
  state: FormAlertState;
  /** paused: the wait from the server (`retryInMinutes`). */
  retryInMinutes?: number;
  /** checkEmail: the address the message was sent to. */
  email?: string;
  /** alreadyRegistered: which detail clashed. */
  taken?: "email" | "mobile";
  /** Sends a new confirmation email (unconfirmed, alreadyRegistered). The link is left out when this is missing. */
  onResend?: () => void;
  /** Asks for a new link (linkInvalid). Used when the page shows the request field in the same screen. */
  onNewLink?: () => void;
  /** Paths of the sign-in and forgot-password screens. */
  signInHref?: string;
  forgotHref?: string;
  className?: string;
};

const TONE: Record<FormAlertState, AlertTone> = {
  paused: "warning",
  unconfirmed: "warning",
  alreadyRegistered: "warning",
  linkInvalid: "warning",
  sessionEnded: "info",
  passwordSaved: "success",
  emailConfirmed: "success",
  checkEmail: "success",
};

/** The state alerts named in G36. Text comes from the `auth` namespace; every alert is announced politely. */
export function FormAlert({ state, retryInMinutes = 15, email = "", taken = "email", onResend, onNewLink, signInHref = "/sign-in", forgotHref = "/forgot-password", className }: Props) {
  const t = useTranslations("auth");
  const links: AlertLink[] = [];
  let message: string;

  switch (state) {
    case "paused": {
      const w = waitLabel(retryInMinutes);
      const wait = w.key === "waitHour" ? t("waitHour") : t("waitMinutes", { minutes: w.minutes });
      message = t("paused", { wait });
      links.push({ label: t("actions.resetPassword"), href: forgotHref });
      break;
    }
    case "unconfirmed":
      message = t("emailNotConfirmed");
      if (onResend) links.push({ label: t("resendConfirmation"), onClick: onResend });
      break;
    case "alreadyRegistered":
      message = taken === "mobile" ? t("mobileTaken") : t("emailTaken");
      links.push({ label: t("actions.signIn"), href: signInHref }, { label: t("actions.resetPassword"), href: forgotHref });
      if (onResend) links.push({ label: t("resendConfirmation"), onClick: onResend });
      break;
    case "linkInvalid":
      message = t("linkInvalid");
      if (onNewLink) links.push({ label: t("actions.newLink"), onClick: onNewLink });
      break;
    case "sessionEnded":
      message = t("sessionExpired");
      break;
    case "passwordSaved":
      message = t("passwordSaved");
      break;
    case "emailConfirmed":
      message = t("emailConfirmed");
      break;
    case "checkEmail":
      // An address inside Arabic text is isolated left to right so its characters keep their order.
      message = t("checkEmail", { email: `⁦${email}⁩` });
      break;
  }

  return <Alert tone={TONE[state]} title={message} links={links.length ? links : undefined} polite className={className} />;
}
