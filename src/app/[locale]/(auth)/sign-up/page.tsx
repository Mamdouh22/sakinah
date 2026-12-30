import { getTranslations, setRequestLocale } from "next-intl/server";
import { SignUpForm } from "@/components/auth/SignUpForm";
import { redirectIfSignedIn } from "@/lib/auth/guards";

/** Sign-up (US1). A signed-in visitor is sent to their own area (FR-030a). */
export default async function Page({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ booking?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await redirectIfSignedIn(locale);
  const t = await getTranslations("auth.signUp");
  return (
    <div className="flex flex-col gap-5">
      <h1 className="m-0 text-page text-ink">{t("title")}</h1>
      <SignUpForm booking={typeof (await searchParams).booking === "string" ? (await searchParams).booking : undefined} />
    </div>
  );
}
