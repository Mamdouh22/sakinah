import { getTranslations, setRequestLocale } from "next-intl/server";
import { AdminApplicationsList, type AdminListRow } from "@/components/onboarding/AdminApplicationsList";
import { Alert } from "@/components/ui/Alert";
import { isLocale } from "@/i18n/routing";
import { requireRole } from "@/lib/auth/guards";
import { isAdminListFilter, isDecisionDone } from "@/lib/onboarding/admin-filters";
import { listApplications } from "@/lib/onboarding/actions";
import { formatDate } from "@/lib/time";

/**
 * The admin's applications list (US2, gap G46). It calls `requireRole` itself (the layout is never the only check) and is
 * linked only from inside the admin area. `?status=` filters, `?decided=` shows the line that confirms a decision.
 */
export default async function Page({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ status?: string; decided?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireRole(["admin"], "/admin/applications");
  const query = await searchParams;
  const filter = isAdminListFilter(query.status) ? query.status : "all";
  const t = await getTranslations();
  const language = isLocale(locale) ? locale : "ar";

  const found = await listApplications(filter === "all" ? {} : { status: filter });
  const rows: AdminListRow[] = found.flatMap((row) =>
    row.status === "awaiting_email"
      ? []
      : [
          {
            id: row.id,
            fullName: row.fullName,
            status: row.status,
            yearsOfExperience: row.yearsOfExperience,
            specialtyCodes: row.specialtyCodes,
            licenceEntered: row.licenceEntered,
            receivedText: formatDate(row.reviewableAt ?? row.submittedAt, language),
          },
        ],
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h1 className="m-0 text-display text-ink" data-testid="area-name">
          {t("adminApplications.title")}
        </h1>
        <p className="m-0 max-w-prose text-body text-ink-2">{t("adminApplications.intro")}</p>
      </div>
      {isDecisionDone(query.decided) ? <Alert tone="success" title={t(`adminApplications.decision.done.${query.decided}`)} polite /> : null}
      <AdminApplicationsList rows={rows} filter={filter} />
    </div>
  );
}
