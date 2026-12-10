"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { completePasswordReset, requestPasswordReset } from "@/lib/auth/actions";
import { messageKey, passwordConfirm, validate, type ErrorCode } from "@/lib/validation";
import { FormAlert } from "./FormAlert";
import { IdentifierField } from "./IdentifierField";
import { PasswordField } from "./PasswordField";
import { useHydrated } from "./use-hydrated";

/** "This link is no longer valid" with a field for the email or mobile number (G37). Any valid input gets the same answer. */
export function ResetLinkInvalidPanel() {
  const t = useTranslations();
  const locale = useLocale();
  const [identifier, setIdentifier] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [note, setNote] = useState<{ kind: "sent" | "cooldown" | "generic" } | { kind: "paused"; minutes: number } | null>(null);
  const [pending, startTransition] = useTransition();
  const ready = useHydrated();

  const empty = validate("required", identifier);
  const rule = empty.ok ? validate("loginIdentifier", identifier) : empty;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    setNote(null);
    if (!rule.ok) return;
    startTransition(async () => {
      const result = await requestPasswordReset({ identifier, locale });
      if (result.ok) setNote({ kind: "sent" });
      else if (result.code === "auth.cooldown") setNote({ kind: "cooldown" });
      else if (result.code === "auth.paused") setNote({ kind: "paused", minutes: result.retryInMinutes });
      else setNote({ kind: "generic" });
    });
  }

  return (
    <form noValidate method="post" onSubmit={onSubmit} className="flex flex-col gap-4" data-testid="link-invalid" data-ready={ready}>
      <FormAlert state="linkInvalid" />
      <p className="m-0 text-body text-ink-2">{t("auth.linkInvalidPage.resetIntro")}</p>
      {note?.kind === "sent" ? <Alert tone="success" title={t("auth.resetSent")} polite /> : null}
      {note?.kind === "cooldown" ? <Alert tone="info" title={t("auth.cooldown")} polite /> : null}
      {note?.kind === "generic" ? <Alert tone="blocking" title={t("auth.genericError")} polite /> : null}
      {note?.kind === "paused" ? <FormAlert state="paused" retryInMinutes={note.minutes} /> : null}
      <IdentifierField name="identifier" onValueChange={setIdentifier} showError={submitted} disabled={pending} />
      <Button type="submit" loading={pending} disabled={!ready} className="w-full">
        {t("auth.linkInvalidPage.submit")}
      </Button>
    </form>
  );
}

type Errors = { password?: ErrorCode; passwordConfirm?: ErrorCode };

/**
 * The new-password form (G37). The token travels in the page and is used up only when the button is pressed. On success
 * the action redirects to sign-in with the "password saved" notice; the person is not signed in.
 */
export function ResetForm({ token }: { token: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Errors>({});
  const [failed, setFailed] = useState<"invalid" | "generic" | null>(null);
  const [pending, startTransition] = useTransition();
  const ready = useHydrated();

  const errors: Errors = {};
  const empty = validate("required", password);
  const rule = empty.ok ? validate("password", password) : empty;
  if (!rule.ok) errors.password = rule.code;
  const confirmEmpty = validate("required", confirm);
  const match = confirmEmpty.ok ? passwordConfirm(password, confirm) : confirmEmpty;
  if (!match.ok) errors.passwordConfirm = match.code;
  const message = (code: ErrorCode | undefined) => (code ? t(`validation.${messageKey(code)}` as never) : undefined);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    setFailed(null);
    setServerErrors({});
    if (errors.password || errors.passwordConfirm) return;
    startTransition(async () => {
      const result = await completePasswordReset({ token, password, passwordConfirm: confirm, locale });
      if (result.code === "invalid") setServerErrors(result.fieldErrors);
      else setFailed(result.code === "auth.linkInvalid" ? "invalid" : "generic");
    });
  }

  if (failed === "invalid") return <ResetLinkInvalidPanel />;

  return (
    // method=post: if the browser ever sends the form itself, what was typed (a password) never goes into the address.
    <form noValidate method="post" onSubmit={onSubmit} className="flex flex-col gap-4" data-testid="reset-form" data-ready={ready}>
      <p className="m-0 text-body text-ink-2">{t("auth.reset.intro")}</p>
      {failed === "generic" ? <Alert tone="blocking" title={t("auth.genericError")} polite /> : null}
      <PasswordField
        name="password"
        label={t("auth.fields.newPassword")}
        autoComplete="new-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={message(serverErrors.password ?? errors.password)}
        showError={submitted}
        disabled={pending}
      />
      <PasswordField
        name="passwordConfirm"
        label={t("auth.fields.newPasswordConfirm")}
        hint=""
        autoComplete="new-password"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        error={message(serverErrors.passwordConfirm ?? errors.passwordConfirm)}
        showError={submitted}
        disabled={pending}
      />
      <Button type="submit" loading={pending} disabled={!ready} className="w-full" data-testid="reset-submit">
        {t("auth.reset.submit")}
      </Button>
    </form>
  );
}
