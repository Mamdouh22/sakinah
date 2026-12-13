import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireRole } from "@/lib/auth/guards";

/**
 * The "application under review" page. Stage 1 shows the text only; Stage 4 replaces it with the real panels chosen
 * from the account's latest application. It never shows an error or a blank page, also when the account has no
 * application row.
 */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireRole(["applicant", "rejected"], "/application");
  const t = await getTranslations("application");
  return (
    <div className="flex max-w-prose flex-col gap-3">
      <h1 className="text-display text-ink" data-testid="application-heading">
        {t("heading")}
      </h1>
      <p className="m-0 text-body text-ink">{t("body")}</p>
      <p className="m-0 text-body text-ink-2">{t("hint")}</p>
    </div>
  );
}
