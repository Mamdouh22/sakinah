import { getTranslations, setRequestLocale } from "next-intl/server";
import { Button } from "@/components/ui/Button";

/** Placeholder until the owner decides the privacy wording (owner decision). */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("auth.legal");
  return (
    <div className="flex flex-col gap-5">
      <h1 className="m-0 text-page text-ink">{t("privacyTitle")}</h1>
      <p className="m-0 text-body text-ink-2">{t("placeholder")}</p>
      <Button href="/sign-up" variant="ghost" className="w-full">
        {t("back")}
      </Button>
    </div>
  );
}
