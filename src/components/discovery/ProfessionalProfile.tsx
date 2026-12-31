"use client";

import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/i18n/routing";
import type { PublicProfessional } from "@/lib/discovery/view";
import { formatMoney } from "@/lib/money";
import { VerificationBadge } from "@/components/onboarding/VerificationBadge";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

export function ProfessionalDetails({ professional: p, heading = false }: { professional: PublicProfessional; heading?: boolean }) {
  const t = useTranslations("discovery");
  const specialties = useTranslations("specialties");
  const locale = useLocale() as Locale;
  return <div className="flex min-w-0 flex-col gap-3 break-words">
    {heading ? <h1 className="text-page font-semibold text-deep">{p.name}</h1> : <h2 className="text-card font-semibold text-deep">{p.name}</h2>}
    {p.handle ? <p><bdi dir="ltr">@{p.handle}</bdi></p> : null}
    <p>{t(p.professionalType)} · {t("experience", { count: p.yearsOfExperience })}</p>
    <VerificationBadge verified={p.verified} concise />
    <div className="flex flex-wrap gap-2">{(p.specialtyEntries ?? p.specialties.map(code => ({ kind: "listed" as const, code }))).map((entry, index) => <span key={index} className="rounded-pill bg-sand px-3 py-1 text-ui">{entry.kind === "listed" ? specialties(entry.code) : <bdi dir="auto">{entry.label}</bdi>}</span>)}</div>
    {p.gender ? <p>{t("gender")}: {t(p.gender)}</p> : null}
    <dl className="flex flex-col gap-2 border-t border-line pt-3">{(["individual", "couple"] as const).map((type) => {
      const price = type === "individual" ? p.priceIndividualMinor : p.priceCoupleMinor;
      return price !== null ? <div key={type} className="flex flex-wrap justify-between gap-2"><dt>{t(type)}</dt><dd>{formatMoney(price, locale, t("currency"))}</dd></div> : null;
    })}</dl>
    <p className="text-ui text-ink-2">{t("noReviews")}</p>
  </div>;
}
export function ProfessionalProfile({ professional }: { professional: PublicProfessional }) {
  const t = useTranslations("discovery");
  return <div className="grid gap-6 xl:grid-cols-3">
    <div className="flex min-w-0 flex-col gap-6 xl:col-span-2">
      <Card><ProfessionalDetails professional={professional} heading /></Card>
      {professional.bio ? <Card><h2 className="mb-3 text-section font-semibold">{t("bio")}</h2><p className="whitespace-pre-wrap break-words" dir="auto">{professional.bio}</p></Card> : null}
      {(["education", "work"] as const).map(kind => professional.career?.some(e => e.kind === kind) ? <Card key={kind}><h2 className="mb-3 text-section font-semibold">{t(kind)}</h2><ol className="flex flex-col gap-4">{professional.career.filter(e => e.kind === kind).map((entry,index) => <li key={index} className="break-words" dir="auto"><h3 className="font-semibold">{entry.title}</h3><p>{entry.institution}</p>{entry.startYear !== null || entry.endYear !== null ? <p dir="ltr">{entry.startYear}{entry.startYear !== null && entry.endYear !== null ? " - " : ""}{entry.endYear}</p> : null}{entry.description ? <p className="whitespace-pre-wrap">{entry.description}</p> : null}</li>)}</ol></Card> : null)}
    </div>
    <Card><h2 className="mb-4 text-section font-semibold">{t("online")}</h2><Button href={`/professionals/${professional.id}/slots`}>{t("chooseTime")}</Button></Card>
  </div>;
}
