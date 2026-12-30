import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { ProfessionalProfile } from "@/components/discovery/ProfessionalProfile";
import { db } from "@/lib/db/client";
import { readProfessional } from "@/lib/discovery/repo";

export default async function Page({ params }: { params: Promise<{ professionalId: string }> }) {
  await connection();
  const { professionalId } = await params;
  const professional = await readProfessional(db(), professionalId);
  const t = await getTranslations("discovery");
  return professional ? <ProfessionalProfile professional={professional} /> : <p role="status">{t("unavailable")}</p>;
}
