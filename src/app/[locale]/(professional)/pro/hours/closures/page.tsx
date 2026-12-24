import { getTranslations, setRequestLocale } from "next-intl/server";
import { ClosuresBoard } from "@/components/availability/ClosuresBoard";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import { requireProfessionalArea } from "@/lib/auth/guards";
import { now } from "@/lib/auth/clock";
import { loadClosuresCore } from "@/lib/availability/closure-actions";
import { db } from "@/lib/db/client";
import { cairoDay } from "@/lib/time";

/**
 * Days off and blocks (FR-008 to FR-011). The page calls `requireProfessionalArea` itself, on every request (FR-015): the
 * layout is not the only check. It reads the professional's own weekly days off and upcoming closures on the server (the
 * one read that includes the private reason, FR-016) and hands them to the board.
 */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const account = await requireProfessionalArea("/pro/hours/closures");
  const t = await getTranslations("closures");
  const result = await loadClosuresCore({ db: db(), now, account: { id: account.id, role: account.role } });
  if (!result.ok) throw new Error("The days off could not be read for a signed-in professional.");
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Link href="/pro/hours" className="focus-ring inline-flex min-h-touch items-center gap-2 self-start rounded-pill font-semibold text-primary underline">
          <Icon name="arrow_back" />
          {t("back_link")}
        </Link>
        <h1 className="text-display text-ink">{t("page_heading")}</h1>
      </div>
      <ClosuresBoard initial={result.page} todayKey={cairoDay(now()).key} />
    </div>
  );
}
