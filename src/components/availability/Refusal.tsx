"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

export type Refusal = { code: string; kind?: "weeklyDayOff" | "closure"; link?: string };

/**
 * The refusal a slot action returned, in words that say what to fix (brief section 8): the shared-rule messages come from
 * the `validation` namespace, the rest from `availability.error`. A refusal caused by a day off links to the closures page.
 * Announced at once (role="alert").
 */
export function RefusalMessage({ refusal }: { refusal: Refusal }) {
  const t = useTranslations();
  const text = (): string => {
    switch (refusal.code) {
      case "slot.window":
        return t("validation.slot.window");
      case "slot.step":
        return t("validation.slot.step");
      case "slot.duration":
        return t("validation.slot.duration");
      case "slot.past":
        return t("availability.error.past");
      case "slot.overlap":
        return t("availability.error.overlap");
      case "slot.crossesMidnight":
        return t("availability.error.crossesMidnight");
      case "slot.protected":
        return t("availability.error.protected");
      case "slot.wrongState":
        return t("availability.error.wrongState");
      case "slot.notFound":
        return t("availability.error.notFound");
      case "access.denied":
        return t("availability.error.denied");
      case "slot.closedDay":
        return t("availability.add_slot_closed_day_error", {
          reason: refusal.kind === "weeklyDayOff" ? t("availability.add_slot_closed_day_weekly") : t("availability.add_slot_closed_day_closure"),
        });
      default:
        return t("availability.error.invalid");
    }
  };
  return (
    <p role="alert" data-refusal={refusal.code} className="m-0 rounded-small bg-bad-bg px-3 py-2 text-caption text-bad-fg">
      {text()}
      {refusal.code === "slot.closedDay" ? (
        <>
          {" "}
          <Link href="/pro/hours/closures" className="focus-ring inline-flex min-h-touch items-center font-semibold underline">
            {t("availability.open_closures_link")}
          </Link>
        </>
      ) : null}
    </p>
  );
}
