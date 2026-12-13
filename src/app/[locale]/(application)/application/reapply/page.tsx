import { getTranslations, setRequestLocale } from "next-intl/server";
import { ReapplyForm } from "@/components/onboarding/ReapplyForm";
import { redirect } from "@/i18n/navigation";
import { isLocale } from "@/i18n/routing";
import { requireRole } from "@/lib/auth/guards";

/**
 * Apply again after a rejection (US3, FR-024). Only role `rejected` sees the form; the application details only, because
 * the account's name and confirmed email are kept. The server action checks the role again.
 */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const account = await requireRole(["applicant", "rejected"], "/application/reapply");
  if (account.role !== "rejected") redirect({ href: "/application", locale: isLocale(locale) ? locale : "ar" });
  const t = await getTranslations("application.reapply");
  return (
    <div className="mx-auto flex w-full max-w-apply flex-col gap-5 rounded-card border border-line bg-white p-5 md:p-6">
      <h1 className="m-0 text-page text-ink" data-testid="application-heading">
        {t("title")}
      </h1>
      <p className="m-0 text-body text-ink-2">{t("intro")}</p>
      <ReapplyForm />
    </div>
  );
}
