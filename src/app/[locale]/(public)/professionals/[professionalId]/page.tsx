import { redirect } from "@/i18n/navigation";
import { handleOwner } from "@/lib/professional/handles";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { ProfessionalProfile } from "@/components/discovery/ProfessionalProfile";
import { db } from "@/lib/db/client";
import { readProfessional } from "@/lib/discovery/repo";

export default async function Page({ params }: { params: Promise<{ professionalId: string; locale: string }> }) {
  await connection();
  const { professionalId, locale } = await params;
  const isId = /^[0-9a-f-]{36}$/i.test(professionalId);
  const id = isId ? professionalId : await handleOwner(db(), professionalId);
  const professional = id ? await readProfessional(db(), id) : null;
  if (professional && !isId && professionalId !== professional.handle) redirect({ href: `/professionals/${professional.handle ?? professional.id}`, locale: locale === "en" ? "en" : "ar" });
  const t = await getTranslations("discovery");
  return professional ? <ProfessionalProfile professional={professional} /> : <p role="status">{t("unavailable")}</p>;
}
