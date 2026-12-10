import { getTranslations, setRequestLocale } from "next-intl/server";
import { SignUpForm } from "@/components/auth/SignUpForm";
import { redirect } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { signedInLandingPath } from "@/lib/auth/signed-in";

/** Sign-up (US1). A signed-in visitor is sent to their own area (FR-030a). */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const landing = await signedInLandingPath();
  if (landing) redirect({ href: landing, locale: locale as Locale });
  const t = await getTranslations("auth.signUp");
  return (
    <div className="flex flex-col gap-5">
      <h1 className="m-0 text-page text-ink">{t("title")}</h1>
      <SignUpForm />
    </div>
  );
}
