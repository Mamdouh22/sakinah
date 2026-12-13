"use client";

import { useLocale, useTranslations } from "next-intl";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusPill, type PillTone } from "@/components/ui/StatusPill";
import { Link, useRouter } from "@/i18n/navigation";
import { ADMIN_LIST_FILTERS, type AdminListFilter } from "@/lib/onboarding/admin-filters";

/** One row, ready to show: the server formats the date and passes plain values (never a licence number or a document). */
export type AdminListRow = {
  id: string;
  fullName: string;
  status: "under_review" | "needs_info" | "approved" | "rejected";
  yearsOfExperience: number;
  specialtyCodes: string[];
  licenceEntered: boolean;
  /** The date the application was received, already written for the page language. */
  receivedText: string;
};

const TONE: Record<AdminListRow["status"], PillTone> = { under_review: "warn", needs_info: "neutral", approved: "ok", rejected: "bad" };

/**
 * G46: the admin's list. A table at 1280 (the specialties have their own column); at 768 the table drops the specialties
 * into a second line under the name; at 360 each row is a stacked card with the status pill first, then name, years,
 * specialties and date. The filter is the segmented control, which scrolls sideways on a narrow screen instead of
 * wrapping. The name opens the review screen. No document and no licence number is listed here.
 */
export function AdminApplicationsList({ rows, filter }: { rows: AdminListRow[]; filter: AdminListFilter }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();

  const options = ADMIN_LIST_FILTERS.map((value) => ({ value, label: t(`adminApplications.filters.${value}`) }));
  const separator = locale === "ar" ? "، " : ", ";
  const specialties = (codes: string[]) => codes.map((code) => t(`specialties.${code}` as never)).join(separator);

  return (
    <div className="flex flex-col gap-4" data-testid="applications-list-wrapper">
      <SegmentedControl
        label={t("adminApplications.filters.label")}
        options={options}
        value={filter}
        onChange={(value) => router.replace(value === "all" ? "/admin/applications" : `/admin/applications?status=${value}`)}
        className="max-w-full self-start overflow-x-auto *:shrink-0 *:whitespace-nowrap"
      />

      {rows.length === 0 ? (
        <p className="m-0 rounded-card border border-line bg-white p-5 text-body text-ink-2" role="status" data-testid="applications-empty">
          {filter === "all" ? t("adminApplications.list.empty") : t("adminApplications.list.emptyFiltered")}
        </p>
      ) : (
        <table className="w-full border-collapse text-ui max-md:block" data-testid="applications-list">
          <caption className="sr-only">{t("adminApplications.list.caption")}</caption>
          <thead className="max-md:sr-only">
            <tr className="bg-sand text-start">
              <th scope="col" className="px-4 py-2 text-start font-semibold text-ink-2">
                {t("adminApplications.list.columns.applicant")}
              </th>
              <th scope="col" className="px-4 py-2 text-start font-semibold text-ink-2">
                {t("adminApplications.list.columns.status")}
              </th>
              <th scope="col" className="tabular px-4 py-2 text-start font-semibold text-ink-2">
                {t("adminApplications.list.columns.years")}
              </th>
              <th scope="col" className="px-4 py-2 text-start font-semibold text-ink-2 max-xl:hidden">
                {t("adminApplications.list.columns.specialties")}
              </th>
              <th scope="col" className="px-4 py-2 text-start font-semibold text-ink-2">
                {t("adminApplications.list.columns.received")}
              </th>
            </tr>
          </thead>
          <tbody className="max-md:flex max-md:flex-col max-md:gap-3">
            {rows.map((row) => (
              <tr
                key={row.id}
                data-status={row.status}
                data-testid="applications-row"
                className="border-b border-line align-top max-md:flex max-md:flex-col max-md:gap-1 max-md:rounded-card max-md:border max-md:bg-white max-md:p-4"
              >
                <td className="px-4 py-3 max-md:px-0 max-md:py-1">
                  <Link
                    href={`/admin/applications/${row.id}`}
                    dir="auto"
                    className="focus-ring inline-flex min-h-touch items-center rounded-pill text-card font-medium text-primary underline"
                  >
                    {row.fullName}
                  </Link>
                  {/* Below 1280 the specialties sit on a second line here; at 1280 they have a column of their own. */}
                  <p className="m-0 text-ui text-ink-2 xl:hidden">{specialties(row.specialtyCodes)}</p>
                  <p className="m-0 text-caption text-ink-3">{row.licenceEntered ? t("adminApplications.list.licenceEntered") : t("adminApplications.list.licenceNotEntered")}</p>
                </td>
                <td className="px-4 py-3 max-md:order-first max-md:px-0 max-md:py-1">
                  <StatusPill label={t(`adminApplications.statuses.${row.status}`)} tone={TONE[row.status]} />
                </td>
                <td
                  data-label={t("adminApplications.list.columns.years")}
                  className="tabular px-4 py-3 max-md:flex max-md:justify-between max-md:gap-3 max-md:px-0 max-md:py-1 max-md:before:font-medium max-md:before:text-ink-2 max-md:before:content-[attr(data-label)]"
                >
                  {row.yearsOfExperience}
                </td>
                <td className="px-4 py-3 text-ink-2 max-xl:hidden">{specialties(row.specialtyCodes)}</td>
                <td
                  data-label={t("adminApplications.list.columns.received")}
                  className="px-4 py-3 max-md:flex max-md:justify-between max-md:gap-3 max-md:px-0 max-md:py-1 max-md:before:font-medium max-md:before:text-ink-2 max-md:before:content-[attr(data-label)]"
                >
                  {row.receivedText}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
