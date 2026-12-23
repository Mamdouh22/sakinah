import { getTranslations, setRequestLocale } from "next-intl/server";
import { AvailabilityBoard } from "@/components/availability/AvailabilityBoard";
import { Button } from "@/components/ui/Button";
import { requireProfessionalArea } from "@/lib/auth/guards";
import { now } from "@/lib/auth/clock";
import { loadWeekCore } from "@/lib/availability/slot-actions";
import { db } from "@/lib/db/client";
import { cairoDay, weekOf } from "@/lib/time";

/**
 * Availability (FR-001, FR-006). The page calls `requireProfessionalArea` itself, on every request (FR-015): the layout is
 * not the only check. It reads the professional's own current week on the server and hands it to the board.
 */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const account = await requireProfessionalArea("/pro/hours");
  const t = await getTranslations("availability");
  const today = cairoDay(now());
  const result = await loadWeekCore({ db: db(), now, account: { id: account.id, role: account.role } }, { weekStart: weekOf(now())[0].key });
  if (!result.ok) throw new Error("The week could not be read for a signed-in professional.");
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex max-w-prose flex-col gap-2">
          <h1 className="text-display text-ink">{t("page_title")}</h1>
          <p className="m-0 text-body text-ink-2">{t("page_instructions")}</p>
        </div>
        <Button variant="ghost" size="md" icon="event_busy" href="/pro/hours/closures">
          {t("days_off_button")}
        </Button>
      </div>
      <AvailabilityBoard initialWeek={result.week} todayKey={today.key} />
    </div>
  );
}
