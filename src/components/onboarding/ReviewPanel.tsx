import { useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { StatusPill, type PillTone } from "@/components/ui/StatusPill";
import type { Locale } from "@/i18n/routing";
import type { ApplicationForReview } from "@/lib/onboarding/applications-repo";
import { formatDate } from "@/lib/time";
import { DecisionForm } from "./DecisionForm";
import { DocumentList } from "./DocumentList";

const TONE: Record<ApplicationForReview["status"], PillTone> = { awaiting_email: "neutral", under_review: "warn", needs_info: "neutral", approved: "ok", rejected: "bad" };

/**
 * G47, the review screen's body. One column at 360 and 768: the details, the documents, the history, then the decision.
 * At 1280 two columns: details, documents and history on the first, the decision on the second (mirrored in Arabic by
 * the grid itself). The documents open through `/api/documents/<id>`; no address is on the page. An application that is
 * no longer under review shows the history and a note instead of the form (a decision is final).
 */
export function ReviewPanel({ review, locale }: { review: ApplicationForReview; locale: Locale }) {
  const t = useTranslations();
  const separator = locale === "ar" ? "، " : ", ";
  const specialties = review.details.specialtyCodes.map((code) => t(`specialties.${code}` as never)).join(separator);
  const decidable = review.status === "under_review";
  const row = "flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line py-2 last:border-b-0";
  const heading = "m-0 text-section text-ink";

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_var(--review-side-width)] xl:items-start" data-testid="review-panel">
      <div className="flex min-w-0 flex-col gap-6">
        <section aria-labelledby="review-details" className="flex flex-col gap-2 rounded-card border border-line bg-white p-5">
          <h2 id="review-details" className={heading}>
            {t("adminApplications.review.sections.details")}
          </h2>
          <dl className="m-0 flex flex-col" data-testid="review-details">
            <div className={row}>
              <dt className="text-ui text-ink-2">{t("adminApplications.review.fields.status")}</dt>
              <dd className="m-0">
                <StatusPill label={t(`adminApplications.statuses.${review.status}`)} tone={TONE[review.status]} />
              </dd>
            </div>
            <div className={row}>
              <dt className="text-ui text-ink-2">{t("adminApplications.review.fields.type")}</dt>
              <dd className="m-0 text-body text-ink">{t(`apply.types.${review.professionalType}`)}</dd>
            </div>
            <div className={row}>
              <dt className="text-ui text-ink-2">{t("adminApplications.review.fields.years")}</dt>
              <dd className="tabular m-0 text-body text-ink">{review.details.yearsOfExperience}</dd>
            </div>
            <div className={row}>
              <dt className="text-ui text-ink-2">{t("adminApplications.review.fields.specialties")}</dt>
              <dd className="m-0 min-w-0 text-body text-ink">{specialties}</dd>
            </div>
            <div className={row}>
              <dt className="text-ui text-ink-2">{t("adminApplications.review.fields.licence")}</dt>
              <dd className="m-0 text-body text-ink" data-testid="review-licence">
                {review.details.licenceNumber ? <span dir="ltr">{review.details.licenceNumber}</span> : t("adminApplications.review.fields.licenceNone")}
              </dd>
            </div>
            <div className={row}>
              <dt className="text-ui text-ink-2">{t("adminApplications.review.fields.licenceType")}</dt>
              <dd className="m-0 text-body text-ink">{t(`apply.types.${review.licenceType}`)}</dd>
            </div>
            <div className={row}>
              <dt className="text-ui text-ink-2">{t("adminApplications.review.fields.submitted")}</dt>
              <dd className="m-0 text-body text-ink">{formatDate(review.details.submittedAt, locale)}</dd>
            </div>
          </dl>
        </section>

        <section aria-labelledby="review-documents" className="flex flex-col gap-3 rounded-card border border-line bg-white p-5">
          <h2 id="review-documents" className={heading}>
            {t("adminApplications.review.sections.documents")}
          </h2>
          {review.documents.length > 0 ? (
            <DocumentList documents={review.documents} replacedIds={review.documents.filter((d) => d.replaced).map((d) => d.id)} />
          ) : (
            <p className="m-0 text-ui text-ink-2">{t("adminApplications.review.documentsEmpty")}</p>
          )}
        </section>

        <section aria-labelledby="review-history" className="flex flex-col gap-3 rounded-card border border-line bg-white p-5">
          <h2 id="review-history" className={heading}>
            {t("adminApplications.review.sections.history")}
          </h2>
          {review.earlierRejections > 0 ? <Alert tone="info" title={t("adminApplications.review.earlierRejections", { count: String(review.earlierRejections) })} /> : null}
          {review.decisions.length === 0 ? (
            <p className="m-0 text-ui text-ink-2">{t("adminApplications.review.historyEmpty")}</p>
          ) : (
            <ol className="m-0 flex list-none flex-col gap-3 p-0" data-testid="review-history">
              {review.decisions.map((d) => (
                <li key={`${d.applicationId}-${d.versionNo}`} className="flex flex-col gap-1 rounded-input bg-sand p-3">
                  <span className="text-ui font-medium text-ink">
                    {t(`adminApplications.review.decisions.${d.decision}`)} · {formatDate(d.decidedAt, locale)}
                  </span>
                  <span className="text-caption text-ink-2">
                    {d.current ? t("adminApplications.review.historyThis") : t("adminApplications.review.historyEarlier")} · {t("adminApplications.review.version", { number: String(d.versionNo) })}
                  </span>
                  {d.reason ? (
                    <blockquote dir="auto" className="m-0 whitespace-pre-line break-words text-ui text-ink">
                      {d.reason}
                    </blockquote>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <section aria-labelledby="review-decision" className="flex flex-col gap-4 rounded-card border border-line bg-white p-5 xl:sticky xl:top-6">
        <h2 id="review-decision" className={heading}>
          {t("adminApplications.review.sections.decision")}
        </h2>
        {decidable ? (
          <DecisionForm applicationId={review.id} versionNo={review.currentVersion} licenceEntered={review.details.licenceNumber !== null} applicantLanguage={review.applicantLanguage} />
        ) : (
          <p className="m-0 text-ui text-ink-2" data-testid="review-closed">
            {t("adminApplications.review.closed")}
          </p>
        )}
      </section>
    </div>
  );
}
