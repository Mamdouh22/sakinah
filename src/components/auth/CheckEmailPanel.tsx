"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Link } from "@/i18n/navigation";
import { resendConfirmation } from "@/lib/auth/actions";
import { CHECK_EMAIL_STORAGE_KEY } from "./SignUpForm";
import { FormAlert } from "./FormAlert";

const subscribe = () => () => {};
const COOLDOWN_SECONDS = 60;

/**
 * The "check your email" state. The address comes from the page state the sign-up form left in this tab
 * (sessionStorage), never from the URL, so it is not written into history or logs.
 */
export function CheckEmailPanel({ booking }: { booking?: string }) {
  const t = useTranslations("auth");
  const locale = useLocale();
  // The server renders without an address; the browser reads it after hydration.
  const email = useSyncExternalStore(
    subscribe,
    () => sessionStorage.getItem(CHECK_EMAIL_STORAGE_KEY) ?? "",
    () => "",
  );
  const [note, setNote] = useState<{ tone: "info" | "paused"; text?: string; minutes?: number } | null>(null);
  const [waiting, setWaiting] = useState(COOLDOWN_SECONDS);
  const [busy, setBusy] = useState(false);

  // The one-per-minute gap starts when the first email is sent.
  useEffect(() => {
    if (waiting <= 0) return;
    const id = setTimeout(() => setWaiting((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [waiting]);

  if (!email) {
    return (
      <div className="flex flex-col gap-4">
        <p className="m-0 text-body text-ink-2">{t("checkEmailPage.noAddress")}</p>
        <Button href="/sign-up" variant="ghost" className="w-full">
          {t("checkEmailPage.backToSignUp")}
        </Button>
      </div>
    );
  }

  async function resend() {
    setBusy(true);
    setNote(null);
    try {
      const result = await resendConfirmation({ identifier: email, locale, ...(booking ? { booking } : {}) });
      if (result.ok) {
        setNote({ tone: "info", text: t("confirmationResent") });
        setWaiting(COOLDOWN_SECONDS);
      } else if (result.code === "auth.cooldown") {
        setNote({ tone: "info", text: t("cooldown") });
        setWaiting(COOLDOWN_SECONDS);
      } else if (result.code === "auth.paused") setNote({ tone: "paused", minutes: result.retryInMinutes });
      else setNote({ tone: "info", text: t("genericError") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {booking ? <p role="status">{t("bookingNeutral")}</p> : <FormAlert state="checkEmail" email={email} />}
      {note?.tone === "paused" ? <FormAlert state="paused" retryInMinutes={note.minutes} /> : null}
      {note?.tone === "info" ? <Alert tone="info" title={note.text ?? ""} polite /> : null}
      <Button variant="ghost" loading={busy} disabled={waiting > 0} onClick={resend} className="w-full" data-testid="resend-confirmation">
        {t("resendConfirmation")}
      </Button>
      {waiting > 0 ? (
        <p className="m-0 text-caption text-ink-3" data-testid="resend-wait">
          {t("cooldown")}
        </p>
      ) : null}
      <p className="m-0 text-center text-ui text-ink-2">
        <Link href={booking ? `/sign-in?next=${encodeURIComponent(`/reserve/continue/${booking}`)}` : "/sign-in"} className="focus-ring inline-flex min-h-touch items-center rounded-pill px-1 font-medium text-primary underline">
          {t("signUp.signIn")}
        </Link>
      </p>
      {booking ? <Button variant="ghost" href={`/reserve/continue/${booking}`}>{t("bookingReturn")}</Button> : null}
    </div>
  );
}
