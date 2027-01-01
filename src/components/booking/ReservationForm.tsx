"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { Field } from "@/components/ui/Field";
import { Textarea } from "@/components/ui/Textarea";
import { Checkbox } from "@/components/ui/Checkbox";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { reserve, refreshReservationOffer } from "@/lib/booking/actions";
import type { readForm } from "@/lib/booking/repo";
import { ReservationSummary } from "./ReservationSummary";
import { useHydrated } from "@/components/auth/use-hydrated";
import { bookingFieldErrors } from "@/lib/validation";
import { BookingAccount } from "./BookingAccount";

export type ReservationFormData = Extract<Awaited<ReturnType<typeof readForm>>, { form: unknown }>["form"];
export function ReservationForm({ data, guest = false }: { data: ReservationFormData; guest?: boolean }) {
  const t = useTranslations("reservation"), d = useTranslations("discovery"), v = useTranslations("validation"), router = useRouter();
  const [offer, setOffer] = useState(data.offer), [values, setValues] = useState({ ...data.prefill, notes: "" });
  const [policy, setPolicy] = useState(false), [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({}), [alert, setAlert] = useState("");
  const [pending, transition] = useTransition();
  const ready = useHydrated();
  const currentErrors = bookingFieldErrors({ contact: values, notes: values.notes, sessionType: offer.sessionType, policyAccepted: policy, dataProcessingConsent: consent });
  const message = (field: string) => errors[field] && currentErrors[field] ? v(currentErrors[field] as never) : undefined;
  function changed(next: typeof offer) {
    setOffer(next); setPolicy(false); setConsent(false); setErrors({}); setAlert("booking.termsChanged");
  }
  return <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
    <h1 className="text-page font-semibold text-deep">{t("title")}</h1>
    <ReservationSummary data={{ ...data, sessionType: offer.sessionType, priceMinor: offer.priceMinor }} />
    {guest ? <BookingAccount attemptId={data.attemptId} /> : null}
    <form method="post" noValidate aria-label={t("title")} className="flex min-w-0 flex-col gap-6" onSubmit={(event) => {
      event.preventDefault(); if (pending) return;
      if (Object.keys(currentErrors).length) { setErrors(currentErrors); setAlert("invalid"); return; }
      transition(async () => {
        try {
          const result = await reserve({ attemptId: data.attemptId, acceptedOfferId: offer.offerId, sessionType: offer.sessionType,
            contact: { name: values.name, mobile: values.mobile, email: values.email }, notes: values.notes, policyAccepted: policy, dataProcessingConsent: consent });
          if (result.ok) { router.push(`/reserve/summary/${result.booking.id}`); return; }
          if ("offer" in result && result.offer) changed(result.offer);
          else if ("fieldErrors" in result) { setErrors(result.fieldErrors); setAlert("invalid"); }
          else {
            if (result.code === "booking.settingsMissing") { setPolicy(false); setConsent(false); }
            setAlert(result.code);
          }
        } catch { setAlert("booking.retryable"); }
      });
    }}>
      <p className="text-ink-2">{t("intro")}</p>
      <SegmentedControl label={d("sessionType")} value={offer.sessionType} disabled={pending}
        options={[{ value: "individual", label: d("individual") }, { value: "couple", label: d("couple") }]} onChange={(type) => {
          if (type !== "individual" && type !== "couple") return;
          transition(async () => { try {
            const result = await refreshReservationOffer(data.attemptId, type);
            if (result.ok && result.form) changed(result.form.offer);
            else if (result.ok && "bookingId" in result) router.push(`/reserve/summary/${result.bookingId}`);
            else if (!result.ok) setAlert(result.code);
          } catch { setAlert("booking.retryable"); } });
        }} />
      {(["name", "mobile", "email"] as const).map((field) => <Field key={field} name={field} label={t(field)} required disabled={pending}
        type={field === "mobile" ? "tel" : field === "email" ? "email" : "text"} autoComplete={field === "mobile" ? "tel" : field}
        dir={field === "name" ? undefined : "ltr"} value={values[field]} showError error={message(field)}
        onBlur={() => setErrors({ ...errors, [field]: currentErrors[field] ?? "" })}
        onChange={(event) => { setValues({ ...values, [field]: event.target.value }); setErrors({ ...errors, [field]: "" }); }} />)}
      <Textarea name="notes" label={t("notes")} max={500} counterText={(count, max) => `${count} / ${max}`} value={values.notes}
        disabled={pending} error={message("notes")} onBlur={() => setErrors({ ...errors, notes: currentErrors.notes ?? "" })} onChange={(event) => setValues({ ...values, notes: event.target.value })} />
      <Card><h2 className="mb-3 text-section font-semibold">{t("policy")}</h2>
        <p lang={offer.policyLanguage} dir={offer.policyLanguage === "ar" ? "rtl" : "ltr"} className="whitespace-pre-wrap break-words">{offer.policyText}</p>
        <p className="my-4 whitespace-pre-wrap break-words">{offer.mandatoryFloorText}</p>
        <Checkbox name="policyAccepted" checked={policy} disabled={pending} onBlur={() => setErrors({ ...errors, policyAccepted: currentErrors.policyAccepted ?? "" })} onChange={(event) => setPolicy(event.target.checked)} label={t("policyTick")}
          error={message("policyAccepted")} />
      </Card>
      <Card><p lang={offer.consentLanguage} dir={offer.consentLanguage === "ar" ? "rtl" : "ltr"} className="mb-4 whitespace-pre-wrap break-words">{offer.consentText}</p>
        <Checkbox name="dataProcessingConsent" checked={consent} disabled={pending} onBlur={() => setErrors({ ...errors, dataProcessingConsent: currentErrors.dataProcessingConsent ?? "" })} onChange={(event) => setConsent(event.target.checked)} label={t("consentTick")}
          error={message("dataProcessingConsent")} />
      </Card>
      {alert && (alert !== "invalid" || Object.keys(currentErrors).length > 0) ? <p role="alert" className="text-clay-deep">{alert === "invalid" ? t("invalid") : v(alert as never)}</p> : null}
      <Button type="submit" disabled={pending || !ready}>{t(pending ? "pending" : "submit")}</Button>
    </form>
  </div>;
}
