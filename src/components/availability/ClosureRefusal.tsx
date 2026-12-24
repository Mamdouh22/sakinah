"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cairoDay, dayNoon, formatDate } from "@/lib/time";
import type { ClosureRefusal } from "./closures-model";

/**
 * The refusal a closures action returned, in words that say what to fix (brief section 8). Shared-rule messages come from
 * the `validation` namespace, the rest from `closures.error`. A refusal about booked sessions names the count (closure) or
 * the dates (weekly day off) and, for a closure, links to the bookings. Announced at once (role="alert").
 */
export function ClosureRefusalMessage({ refusal, id }: { refusal: ClosureRefusal; id?: string }) {
  const t = useTranslations();
  const locale = useLocale() as Locale;
  const text = (): string => {
    switch (refusal.code) {
      case "closure.range":
        return t("validation.closure.range");
      case "closure.past":
        return t("validation.closure.past");
      case "closure.reason":
        return t("validation.closure.reason");
      case "weekday.invalid":
        return t("validation.weekday.invalid");
      case "weekday.bookedSlots": {
        const dates = "dates" in refusal ? refusal.dates : [];
        const list = new Intl.ListFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { style: "long", type: "conjunction" });
        return t("closures.error.weeklyBooked", { dates: list.format(dates.map((key) => formatDate(dayNoon(cairoDay(`${key}T12:00:00Z`)), locale))) });
      }
      case "closure.bookedSlots":
        return t("closures.booked_overlap_warning", { count: "count" in refusal ? refusal.count : 0 });
      case "closure.notFound":
        return t("closures.error.notFound");
      case "access.denied":
        return t("availability.error.denied");
      default:
        return t("closures.error.invalid");
    }
  };
  return (
    <p id={id} role="alert" data-refusal={refusal.code} className="m-0 rounded-small bg-bad-bg px-3 py-2 text-caption text-bad-fg">
      {text()}
      {refusal.code === "closure.bookedSlots" && "link" in refusal ? (
        <>
          {" "}
          <Link href="/pro/bookings" className="focus-ring inline-flex min-h-touch items-center font-semibold underline">
            {t("closures.open_bookings_link")}
          </Link>
        </>
      ) : null}
    </p>
  );
}
