"use client";

import { useTranslations } from "next-intl";
import type { SlotState } from "@/lib/availability/slots";

/** The state as words (never colour alone): available, blocked, booked and awaiting review, booked and confirmed. */
export function StateLabel({ state }: { state: SlotState }) {
  const t = useTranslations("availability");
  switch (state) {
    case "open":
      return <>{t("state_open")}</>;
    case "blocked":
      return <>{t("state_blocked")}</>;
    case "held":
      return <>{t("state_held")}</>;
    default:
      return <>{t("state_confirmed")}</>;
  }
}
