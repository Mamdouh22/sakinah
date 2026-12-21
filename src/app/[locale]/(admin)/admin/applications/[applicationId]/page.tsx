import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { VerificationBadge } from "@/components/onboarding/VerificationBadge";
import { ReviewPanel } from "@/components/onboarding/ReviewPanel";
import { Link } from "@/i18n/navigation";
import { isLocale } from "@/i18n/routing";
import { requireRole } from "@/lib/auth/guards";
import { getApplicationForReview } from "@/lib/onboarding/actions";

/**
 * One application for review (US2, gap G47). It calls `requireRole` itself. An id that is not an application is a plain
 * "not found", the same for every kind of bad id. The documents open only through `/api/documents/<id>`.
 */
export default async function Page({ params }: { params: Promise<{ locale: string; applicationId: string }> }) {
  const { locale, applicationId } = await params;
  setRequestLocale(locale);
  await requireRole(["admin"], `/admin/applications/${applicationId}`);
  const review = await getApplicationForReview(applicationId);
  if (!review) notFound();
  const t = await getTranslations();

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col items-start gap-1">
        <Link href="/admin/applications" className="focus-ring inline-flex min-h-touch items-center rounded-pill px-1 text-ui font-medium text-primary underline">
          {t("adminApplications.review.back")}
        </Link>
        <h1 className="m-0 text-display text-ink" dir="auto" data-testid="review-name">
          {review.details.fullName}
        </h1>
        <VerificationBadge verified={review.hasVerificationBadge} />
      </div>
      <ReviewPanel review={review} locale={isLocale(locale) ? locale : "ar"} />
    </div>
  );
}
