import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { SlotPicker } from "@/components/booking/SlotPicker";
import { db } from "@/lib/db/client";
import { now } from "@/lib/auth/clock";
import { readBookableWeek } from "@/lib/discovery/repo";

export default async function Page({ params, searchParams }: { params: Promise<{ professionalId: string }>; searchParams: Promise<{ week?: string }> }) {
  await connection();
  const { professionalId } = await params;
  const { week } = await searchParams;
  const data = await readBookableWeek(db(), professionalId, now(), typeof week === "string" ? week : undefined);
  const t = await getTranslations("discovery");
  return data ? <SlotPicker data={data} /> : <p role="status">{t("unavailable")}</p>;
}
