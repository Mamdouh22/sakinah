import { getTranslations, setRequestLocale } from "next-intl/server";
import { UpdateForm } from "@/components/onboarding/UpdateForm";
import { redirect } from "@/i18n/navigation";
import { isLocale } from "@/i18n/routing";
import { now } from "@/lib/auth/clock";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db/client";
import { loadApplicationView } from "@/lib/onboarding/application-page";
import { scheduleNotifications } from "@/lib/onboarding/schedule";

/**
 * Update an application that needs more information (US3). Only role `applicant` with the latest application in
 * "needs more information" sees the form; every other state goes back to `/application`. The server action checks
 * the same again, so this redirect is only a courtesy.
 */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const account = await requireRole(["applicant"], "/application/update");
  const language = isLocale(locale) ? locale : "ar";
  const view = await loadApplicationView(db(), { id: account.id, role: account.role }, now());
  // This visit made the application reviewable (research R-08): send the "application waiting" email after the response.
  if (view.healed) scheduleNotifications();
  if (view.panel !== "needs_info" || !view.applicationId || !view.details) redirect({ href: "/application", locale: language });
  const t = await getTranslations("application.update");
  return (
    <div className="mx-auto flex w-full max-w-apply flex-col gap-5 rounded-card border border-line bg-white p-5 md:p-6">
      <h1 className="m-0 text-page text-ink" data-testid="application-heading">
        {t("title")}
      </h1>
      <p className="m-0 text-body text-ink-2">{t("intro")}</p>
      <UpdateForm applicationId={view.applicationId!} details={view.details!} documents={view.documents} />
    </div>
  );
}
