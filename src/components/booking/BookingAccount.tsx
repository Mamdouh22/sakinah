"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/Button";
import { beginBookingContinuation, finishBookingContinuation } from "@/lib/booking/continuation-actions";
import { useHydrated } from "@/components/auth/use-hydrated";

export function BookingAccount({ attemptId, bookingId }: { attemptId?: string; bookingId?: string }) {
  const t = useTranslations("bookingAuth"), router = useRouter(), ready = useHydrated();
  const [pending, transition] = useTransition(), [failed, setFailed] = useState(false);
  return <div className="my-6 flex flex-col gap-4">
    <p>{t("optional")}</p>
    <Button variant="ghost" disabled={pending || !ready} onClick={() => transition(async () => {
      try { const result = await beginBookingContinuation({ attemptId, bookingId }); if (result.ok) router.push(`/reserve/continue/${result.id}`); else setFailed(true); }
      catch { setFailed(true); }
    })}>{t(bookingId ? "options" : "signIn")}</Button>
    {failed ? <p role="alert">{t("refused")}</p> : null}
  </div>;
}
export function BookingAttachment({ id, selection }: { id: string; selection: boolean }) {
  const t = useTranslations("bookingAuth"), ready = useHydrated();
  const [pending, transition] = useTransition(), [failed, setFailed] = useState(false);
  return <div className="flex flex-col gap-4">
    <Button disabled={pending || !ready} onClick={() => transition(async () => { try { const result = await finishBookingContinuation(id); if (!result.ok) setFailed(true); } catch { setFailed(true); } })}>{t(selection ? "returnSelection" : "attach")}</Button>
    {failed ? <p role="alert">{t("refused")}</p> : null}
  </div>;
}
