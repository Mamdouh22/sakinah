"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { resendConfirmation } from "@/lib/auth/actions";
import { messageKey, validate } from "@/lib/validation";
import { FormAlert } from "./FormAlert";
import { useHydrated } from "./use-hydrated";
import { ltrValueClass } from "./value-align";

/**
 * "This link is no longer valid" with a field for the email address (G37). Submitting always gets the same answer for
 * any address that looks like an email. Used by the confirmation page; the reset page gets its own in the reset story.
 */
export function LinkInvalidPanel() {
  const t = useTranslations();
  const locale = useLocale();
  const [value, setValue] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [note, setNote] = useState<{ kind: "sent" | "cooldown" | "generic" } | { kind: "paused"; minutes: number } | null>(null);
  const [pending, startTransition] = useTransition();
  const ready = useHydrated();

  const empty = validate("required", value);
  const rule = empty.ok ? validate("email", value) : empty;
  const error = rule.ok ? undefined : t(`validation.${messageKey(rule.code)}` as never);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    setNote(null);
    if (!rule.ok) return;
    startTransition(async () => {
      const result = await resendConfirmation({ identifier: value, locale });
      if (result.ok) setNote({ kind: "sent" });
      else if (result.code === "auth.cooldown") setNote({ kind: "cooldown" });
      else if (result.code === "auth.paused") setNote({ kind: "paused", minutes: result.retryInMinutes });
      else setNote({ kind: "generic" });
    });
  }

  return (
    <form noValidate method="post" onSubmit={onSubmit} className="flex flex-col gap-4" data-testid="link-invalid" data-ready={ready}>
      <FormAlert state="linkInvalid" />
      <p className="m-0 text-body text-ink-2">{t("auth.linkInvalidPage.intro")}</p>
      {note?.kind === "sent" ? <Alert tone="success" title={t("auth.confirmationResent")} polite /> : null}
      {note?.kind === "cooldown" ? <Alert tone="info" title={t("auth.cooldown")} polite /> : null}
      {note?.kind === "generic" ? <Alert tone="blocking" title={t("auth.genericError")} polite /> : null}
      {note?.kind === "paused" ? <FormAlert state="paused" retryInMinutes={note.minutes} /> : null}
      <Field
        label={t("auth.fields.email")}
        name="email"
        type="email"
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        dir="ltr"
        inputClassName={ltrValueClass(locale)}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        error={error}
        showError={submitted}
        disabled={pending}
      />
      <Button type="submit" loading={pending} disabled={!ready} className="w-full">
        {t("auth.linkInvalidPage.submit")}
      </Button>
    </form>
  );
}
