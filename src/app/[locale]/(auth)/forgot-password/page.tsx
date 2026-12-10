import { getTranslations, setRequestLocale } from "next-intl/server";
import { ForgotForm } from "@/components/auth/ForgotForm";
import { redirectIfSignedIn } from "@/lib/auth/guards";

/** Forgot password (US3). A signed-in visitor is sent to their own area (FR-030a). */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await redirectIfSignedIn(locale);
  const t = await getTranslations("auth.forgot");
  return (
    <div className="flex flex-col gap-5">
      <h1 className="m-0 text-page text-ink">{t("title")}</h1>
      <ForgotForm />
    </div>
  );
}
