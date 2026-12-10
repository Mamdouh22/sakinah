"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { confirmEmail } from "@/lib/auth/actions";
import { LinkInvalidPanel } from "./LinkInvalidPanel";
import { useHydrated } from "./use-hydrated";

/** The Confirm email button (G37). The token travels in the page; pressing the button is what uses it up. */
export function ConfirmEmailForm({ token }: { token: string }) {
  const t = useTranslations("auth");
  const locale = useLocale();
  const [failed, setFailed] = useState<"invalid" | "generic" | null>(null);
  const [pending, startTransition] = useTransition();
  const ready = useHydrated();

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFailed(null);
    startTransition(async () => {
      // On success the action redirects to sign-in; it returns only when something went wrong.
      const result = await confirmEmail(token, locale);
      if (result) setFailed(result.code === "auth.linkInvalid" ? "invalid" : "generic");
    });
  }

  if (failed === "invalid") return <LinkInvalidPanel />;

  return (
    <form method="post" onSubmit={onSubmit} className="flex flex-col gap-4" data-ready={ready}>
      <p className="m-0 text-body text-ink-2">{t("confirm.intro")}</p>
      {failed === "generic" ? <Alert tone="blocking" title={t("genericError")} polite /> : null}
      <Button type="submit" loading={pending} disabled={!ready} className="w-full" data-testid="confirm-email-button">
        {t("confirm.button")}
      </Button>
    </form>
  );
}
