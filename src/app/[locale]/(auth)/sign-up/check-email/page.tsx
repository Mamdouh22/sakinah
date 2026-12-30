import { getTranslations, setRequestLocale } from "next-intl/server";
import { CheckEmailPanel } from "@/components/auth/CheckEmailPanel";

export default async function Page({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ booking?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("auth.checkEmailPage");
  return (
    <div className="flex flex-col gap-5">
      <h1 className="m-0 text-page text-ink">{t("title")}</h1>
      <CheckEmailPanel booking={typeof (await searchParams).booking === "string" ? (await searchParams).booking : undefined} />
    </div>
  );
}
