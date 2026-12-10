"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Link } from "@/i18n/navigation";
import { requestPasswordReset } from "@/lib/auth/actions";
import { messageKey, validate, type ErrorCode } from "@/lib/validation";
import { FormAlert } from "./FormAlert";
import { IdentifierField } from "./IdentifierField";
import { useHydrated } from "./use-hydrated";

type Note = { kind: "sent" | "cooldown" | "generic" } | { kind: "paused"; minutes: number } | null;

const linkClass = "focus-ring inline-flex min-h-touch items-center rounded-pill px-1 font-medium text-primary underline";

/**
 * Forgot password (G37). One field for an email or a mobile number. Any valid input gets the same neutral answer, so the
 * screen never shows whether an account matched or where the link went (FR-015, contracts/auth-actions.md).
 */
export function ForgotForm() {
  const t = useTranslations();
  const locale = useLocale();
  const [identifier, setIdentifier] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<ErrorCode | undefined>();
  const [note, setNote] = useState<Note>(null);
  const [pending, startTransition] = useTransition();
  const ready = useHydrated();

  const empty = validate("required", identifier);
  const rule = empty.ok ? validate("loginIdentifier", identifier) : empty;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    setNote(null);
    setServerError(undefined);
    if (!rule.ok) return;
    startTransition(async () => {
      const result = await requestPasswordReset({ identifier, locale });
      if (result.ok) setNote({ kind: "sent" });
      else if (result.code === "invalid") setServerError(result.fieldErrors.identifier);
      else if (result.code === "auth.cooldown") setNote({ kind: "cooldown" });
      else setNote({ kind: "paused", minutes: result.retryInMinutes });
    });
  }

  return (
    <form noValidate method="post" onSubmit={onSubmit} className="flex flex-col gap-4" data-testid="forgot-form" data-ready={ready}>
      <p className="m-0 text-body text-ink-2">{t("auth.forgot.intro")}</p>
      {note?.kind === "sent" ? <Alert tone="success" title={t("auth.resetSent")} polite /> : null}
      {note?.kind === "cooldown" ? <Alert tone="info" title={t("auth.cooldown")} polite /> : null}
      {note?.kind === "generic" ? <Alert tone="blocking" title={t("auth.genericError")} polite /> : null}
      {note?.kind === "paused" ? <FormAlert state="paused" retryInMinutes={note.minutes} /> : null}
      <IdentifierField
        name="identifier"
        onValueChange={setIdentifier}
        error={serverError ? t(`validation.${messageKey(serverError)}` as never) : undefined}
        showError={submitted}
        disabled={pending}
      />
      <Button type="submit" loading={pending} disabled={!ready} className="w-full">
        {t("auth.forgot.submit")}
      </Button>
      <p className="m-0 text-center text-ui text-ink-2">
        <Link href="/sign-in" className={linkClass}>
          {t("auth.forgot.back")}
        </Link>
      </p>
    </form>
  );
}
