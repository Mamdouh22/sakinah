"use client";
import { useLocale, useTranslations } from "next-intl";
import { Card } from "@/components/ui/Card";
import { formatDate, formatTime } from "@/lib/time";
import { formatMoney } from "@/lib/money";
import type { Locale } from "@/i18n/routing";

export type SummaryData = { professionalName: string; startsAt: string; durationMinutes: number; sessionType: "individual" | "couple"; priceMinor: number;
  uploadCutoffAt: string; noticeClass: "standard" | "short_notice"; reference?: string; status?: string };
export function ReservationSummary({ data }: { data: SummaryData }) {
  const t = useTranslations("reservation"), d = useTranslations("discovery"), locale = useLocale() as Locale;
  const statuses = useTranslations("ui.status");
  const Heading = data.reference ? "h1" : "h2";
  return <Card><section aria-label={t("summary")} data-testid="reservation-summary" data-starts-at={data.startsAt} data-price-minor={data.priceMinor}>
    <Heading className="mb-4 text-section font-semibold">{t("summary")}</Heading>
    <div className="flex flex-col gap-3 break-words">
      <p>{data.professionalName}</p><p>{formatDate(data.startsAt, locale)} · <bdi>{formatTime(data.startsAt, locale)}</bdi> · {d("cairo")}</p>
      <p>{d(data.sessionType)} · {d("duration", { count: data.durationMinutes })}</p>
      <p>{formatMoney(data.priceMinor, locale, d("currency"))}</p>
      <p>{d(data.noticeClass === "short_notice" ? "shortNotice" : "standardNotice")}</p>
      {data.reference ? <p>{t("reference")}: <bdi data-testid="reference">{data.reference}</bdi></p> : null}
      <p>{t(data.reference ? "cutoff" : "estimatedCutoff")}: <bdi data-testid="cutoff">{formatDate(data.uploadCutoffAt, locale)} · {formatTime(data.uploadCutoffAt, locale)}</bdi> · {d("cairo")}</p>
      {data.status ? <p role="status">{data.status === "awaiting" ? t("held") : t("savedState", { status: statuses((data.status === "rejected" ? "mismatch" : data.status) as never) })}</p> : null}
    </div>
  </section></Card>;
}
