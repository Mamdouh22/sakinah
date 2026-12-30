"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Link } from "@/i18n/navigation";
import { resendConfirmation, signIn } from "@/lib/auth/actions";
import { messageKey, validate, type ErrorCode } from "@/lib/validation";
import { CheckRow } from "./CheckRow";
import { FormAlert } from "./FormAlert";
import { IdentifierField } from "./IdentifierField";
import { PasswordField } from "./PasswordField";
import { useHydrated } from "./use-hydrated";

type Outcome =
  | { kind: "invalid" }
  | { kind: "unconfirmed" }
  | { kind: "paused"; minutes: number }
  | { kind: "generic" }
  | null;

type Note = "sent" | "cooldown" | { paused: number } | null;

const linkClass = "focus-ring inline-flex min-h-touch items-center rounded-pill px-1 font-medium text-primary underline";

/**
 * The one sign-in screen for every role (G30). Wrong details, unknown details and an unconfirmed account's wrong
 * password all show the same alert and name no field (FR-015). The password stays in this component only while the
 * person types, and is sent to the server action, never to the address bar.
 */
export function SignInForm({ next, bookingSignup }: { next?: string; bookingSignup?: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [keep, setKeep] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<{ identifier?: ErrorCode; password?: ErrorCode }>({});
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [note, setNote] = useState<Note>(null);
  const [pending, startTransition] = useTransition();
  const ready = useHydrated();

  const identifierEmpty = validate("required", identifier);
  const identifierRule = identifierEmpty.ok ? validate("loginIdentifier", identifier) : identifierEmpty;
  const passwordRule = validate("required", password);
  const message = (code: ErrorCode | undefined) => (code ? t(`validation.${messageKey(code)}` as never) : undefined);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    setOutcome(null);
    setNote(null);
    setServerErrors({});
    if (!identifierRule.ok || !passwordRule.ok) return;
    startTransition(async () => {
      // On success the action redirects and does not return.
      const result = await signIn({ identifier, password, keepSignedIn: keep, next, locale });
      if (result.code === "invalid") setServerErrors(result.fieldErrors);
      else if (result.code === "auth.invalidCredentials") setOutcome({ kind: "invalid" });
      else if (result.code === "auth.emailNotConfirmed") setOutcome({ kind: "unconfirmed" });
      else if (result.code === "auth.paused") setOutcome({ kind: "paused", minutes: result.retryInMinutes });
      else setOutcome({ kind: "generic" });
    });
  }

  function resend() {
    startTransition(async () => {
      const booking = next?.match(/^\/reserve\/continue\/([a-f0-9-]{36})$/)?.[1];
      const result = await resendConfirmation({ identifier, locale, ...(booking ? { booking } : {}) });
      if (result.ok) setNote("sent");
      else if (result.code === "auth.cooldown") setNote("cooldown");
      else if (result.code === "auth.paused") setNote({ paused: result.retryInMinutes });
    });
  }

  return (
    // method=post: if the browser ever sends the form itself, what was typed (a password) never goes into the address.
    <form noValidate method="post" onSubmit={onSubmit} className="flex flex-col gap-4" data-testid="sign-in-form" data-ready={ready}>
      {outcome?.kind === "invalid" ? <Alert tone="blocking" title={t("auth.invalidCredentials")} polite /> : null}
      {outcome?.kind === "unconfirmed" ? <FormAlert state="unconfirmed" onResend={resend} /> : null}
      {outcome?.kind === "paused" ? <FormAlert state="paused" retryInMinutes={outcome.minutes} /> : null}
      {outcome?.kind === "generic" ? <Alert tone="blocking" title={t("auth.genericError")} polite /> : null}
      {note === "sent" ? <Alert tone="success" title={t("auth.confirmationResent")} polite /> : null}
      {note === "cooldown" ? <Alert tone="info" title={t("auth.cooldown")} polite /> : null}
      {note && typeof note === "object" ? <FormAlert state="paused" retryInMinutes={note.paused} /> : null}

      <IdentifierField
        name="identifier"
        onValueChange={setIdentifier}
        error={message(serverErrors.identifier)}
        showError={submitted}
        disabled={pending}
      />
      <PasswordField
        name="password"
        hint=""
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={message(serverErrors.password ?? (passwordRule.ok ? undefined : passwordRule.code))}
        showError={submitted}
        disabled={pending}
      />

      <CheckRow phrase="staySignedIn" name="keepSignedIn" checked={keep} onChange={(e) => setKeep(e.target.checked)} disabled={pending} />

      <Button type="submit" loading={pending} disabled={!ready} className="w-full">
        {t("auth.signIn.submit")}
      </Button>

      <p className="m-0 text-center text-ui text-ink-2">
        <Link href="/forgot-password" className={linkClass}>
          {t("auth.forgotPassword")}
        </Link>
      </p>
      {(!next?.match(/^(?:\/en)?\/reserve\/continue\/[a-f0-9-]{36}$/) || bookingSignup) ? <p className="m-0 text-center text-ui text-ink-2">
        {t("auth.signIn.noAccount")}{" "}
        <Link href={bookingSignup ? `/sign-up?booking=${bookingSignup}` : "/sign-up"} className={linkClass}>
          {t("auth.signIn.createAccount")}
        </Link>
      </p> : null}
    </form>
  );
}
