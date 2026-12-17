import { getTranslations, setRequestLocale } from "next-intl/server";
import { DocumentList } from "@/components/onboarding/DocumentList";
import { StatusPanel } from "@/components/onboarding/StatusPanel";
import { isLocale } from "@/i18n/routing";
import { now } from "@/lib/auth/clock";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db/client";
import { loadApplicationView } from "@/lib/onboarding/application-page";
import { scheduleNotifications } from "@/lib/onboarding/schedule";
import { formatDate } from "@/lib/time";

/**
 * The applicant's status page (US3, gap G43). One panel, chosen from the account's latest application: under review,
 * needs more information, or rejected. It never shows an error or a blank page, also when the account has no
 * application row. It calls `requireRole` itself (the layout is never the only check), and an application that is still
 * `awaiting_email` is made reviewable here (research R-08).
 */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const account = await requireRole(["applicant", "rejected"], "/application");
  const view = await loadApplicationView(db(), { id: account.id, role: account.role }, now());
  // This visit made the application reviewable (research R-08): send the "application waiting" email after the response.
  if (view.healed) scheduleNotifications();
  const t = await getTranslations();
  const language = isLocale(locale) ? locale : "ar";

  const type = view.professionalType === "therapist" ? t("apply.types.therapist") : null;
  const documents = view.documents.length > 0 ? (
    <section aria-labelledby="application-documents" className="flex flex-col gap-2">
      <h2 id="application-documents" className="m-0 text-card text-ink">
        {t("application.documents.title")}
      </h2>
      <DocumentList documents={view.documents} />
    </section>
  ) : null;

  if (view.panel === "needs_info") {
    return (
      <StatusPanel
        kind="needs_info"
        heading={t("application.needsInfo.heading")}
        body={t("application.needsInfo.body")}
        lines={type ? [t("application.typeLine", { type })] : []}
        quote={view.message ? { label: t("application.messageLabel"), text: view.message } : null}
        action={account.role === "applicant" ? { label: t("application.needsInfo.action"), href: "/application/update" } : null}
      >
        {documents}
      </StatusPanel>
    );
  }

  if (view.panel === "rejected") {
    return (
      <StatusPanel
        kind="rejected"
        heading={t("application.rejected.heading")}
        body={t("application.rejected.body")}
        lines={type ? [t("application.typeLine", { type })] : []}
        quote={view.message ? { label: t("application.reasonLabel"), text: view.message } : null}
        // Only an account whose role is `rejected` may apply again.
        action={account.role === "rejected" ? { label: t("application.rejected.action"), href: "/application/reapply" } : null}
      >
        {documents}
      </StatusPanel>
    );
  }

  const lines = [
    ...(view.receivedAt ? [t("application.received", { date: formatDate(view.receivedAt, language) })] : []),
    t("application.answerTime"),
    ...(view.email ? [t("application.notified", { email: view.email })] : []),
    ...(type ? [t("application.typeLine", { type })] : []),
  ];
  return (
    <StatusPanel kind="under_review" heading={t("application.heading")} body={t("application.body")} lines={lines}>
      <p className="m-0 text-ui text-ink-2">{t("application.hint")}</p>
      {documents}
    </StatusPanel>
  );
}
