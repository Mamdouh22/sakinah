"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/i18n/routing";
import { Link } from "@/i18n/navigation";
import { filterProfessionals, type PublicProfessional } from "@/lib/discovery/view";
import { SPECIALTY_CODES } from "@/lib/onboarding/specialties";
import { Field } from "@/components/ui/Field";
import { Dropdown } from "@/components/ui/Dropdown";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ProfessionalDetails } from "./ProfessionalProfile";

export function Directory({ professionals }: { professionals: PublicProfessional[] }) {
  const t = useTranslations("discovery");
  const specialties = useTranslations("specialties");
  const locale = useLocale() as Locale;
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [gender, setGender] = useState("");
  const results = filterProfessionals(professionals, { q, role, specialty, gender }, locale, (code) => specialties(code));
  const options = (values: string[], label: (value: string) => string) => ["", ...values].map((value) => ({ value, label: value ? label(value) : t("all"), text: value ? label(value) : t("all") }));
  return <div className="flex flex-col gap-6">
    <div><h1 className="text-page font-semibold text-deep">{t("title")}</h1><p className="mt-2 text-ink-2">{t("intro")}</p></div>
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <Field type="search" label={t("search")} value={q} onChange={(event) => setQ(event.target.value)} />
      <Dropdown label={t("role")} options={options(["therapist"], (value) => t(value))} value={role} onChange={setRole} />
      <Dropdown label={t("specialty")} options={options([...SPECIALTY_CODES], (value) => specialties(value))} value={specialty} onChange={setSpecialty} />
      <Dropdown label={t("gender")} options={options(["male", "female"], (value) => t(value))} value={gender} onChange={setGender} />
    </div>
    <p role="status">{t("results", { count: results.length })}</p>
    {results.length ? <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{results.map((professional) =>
      <Card key={professional.id} className="min-w-0">
        <ProfessionalDetails professional={professional} />
        <Link href={`/professionals/${professional.id}`} className="focus-ring mt-4 inline-flex min-h-touch items-center rounded-pill px-4 font-medium text-primary">{t("profile")}</Link>
      </Card>,
    )}</div> : <Card tone="info"><p>{t("empty")}</p><Button variant="ghost" onClick={() => { setQ(""); setRole(""); setSpecialty(""); setGender(""); }} >{t("reset")}</Button></Card>}
  </div>;
}
