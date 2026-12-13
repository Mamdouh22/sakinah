import { getTranslations, setRequestLocale } from "next-intl/server";
import { ApplyForm } from "@/components/onboarding/ApplyForm";
import { ClientCannotApplyPanel } from "@/components/onboarding/ClientCannotApplyPanel";
import { redirect } from "@/i18n/navigation";
import { isLocale } from "@/i18n/routing";
import { getCurrentAccount } from "@/lib/auth/guards";
import { landingPathFor } from "@/lib/auth/landing";

/**
 * The professional application (US1). Signed out: the form. A client sees the "cannot apply" panel and is offered no
 * conversion. An applicant, a rejected account, a professional or an admin goes straight to their own landing path
 * (FR-007a). `/sign-up` is a separate page and is not changed.
 */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("apply");
  const account = await getCurrentAccount();

  if (account && account.role !== "client") redirect({ href: landingPathFor(account.role), locale: isLocale(locale) ? locale : "ar" });

  if (account) {
    return (
      <div className="flex flex-col gap-5" data-wide>
        <h1 className="m-0 text-page text-ink">{t("title")}</h1>
        <ClientCannotApplyPanel backHref={landingPathFor(account.role)} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5" data-wide>
      <h1 className="m-0 text-page text-ink">{t("title")}</h1>
      <p className="m-0 text-body text-ink-2">{t("intro")}</p>
      <ApplyForm />
    </div>
  );
}
