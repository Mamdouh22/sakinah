"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import type { Locale } from "@/i18n/routing";
import { blockSlot, deleteSlot, unblockSlot } from "@/lib/availability/actions";
import type { SlotView } from "@/lib/availability/slot-actions";
import { formatDate, formatTimeRange } from "@/lib/time";
import { endsAt } from "./model";
import { RefusalMessage, type Refusal } from "./Refusal";
import { StateLabel } from "./StateLabel";
import { isProtectedState } from "@/lib/availability/slots";

export type SlotChange = "deleted" | "blocked" | "unblocked";

type Props = {
  slot: SlotView;
  onClose: () => void;
  onChanged: (change: SlotChange, slot: SlotView) => void;
  /** A slot that is no longer what the screen thought: the board reloads the week. */
  onStale: () => void;
  showHeading?: boolean;
};

/**
 * The selected time (FR-006, design `admin-availability.dc.html` side card): block or delete an `open` slot, unblock a
 * `blocked` one. A `held` or `confirmed` slot offers only a link to the booking and never a way to change it (FR-007).
 * The server checks ownership and state again on every call.
 */
export function SlotDetailPanel({ slot, onClose, onChanged, onStale, showHeading = true }: Props) {
  const t = useTranslations("availability");
  const locale = useLocale() as Locale;
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<SlotChange | null>(null);

  const run = (change: SlotChange, call: typeof deleteSlot) => {
    setRefusal(null);
    setBusy(change);
    startTransition(async () => {
      const result = await call({ slotId: slot.id });
      if (result.ok) onChanged(change, result.slot ?? slot);
      else {
        setRefusal(result);
        if (result.code === "slot.wrongState" || result.code === "slot.notFound") onStale();
      }
      setBusy(null);
    });
  };

  const protectedSlot = isProtectedState(slot.state);
  return (
    <section aria-labelledby="slot-detail-heading" data-testid="slot-detail" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        {showHeading ? (
          <h2 id="slot-detail-heading" className="text-card font-semibold text-ink">
            {t("selected_time_heading")}
          </h2>
        ) : (
          <span id="slot-detail-heading" className="sr-only">
            {t("selected_time_heading")}
          </span>
        )}
        <Button variant="ghost" size="md" onClick={onClose} className="ms-auto">
          {t("close_button")}
        </Button>
      </div>
      <div className="rounded-input bg-sand px-4 py-3 text-ui">
        <strong className="block">{formatDate(slot.startsAt, locale)}</strong>
        <span dir="ltr" className="block text-start text-ink-2">
          {formatTimeRange(slot.startsAt, endsAt(slot), locale)}
        </span>
        <span className="mt-1 block text-caption text-ink-2">
          <StateLabel state={slot.state} />
        </span>
      </div>
      {slot.state === "open" ? (
        <div className="flex flex-wrap gap-3">
          <Button variant="ghost" size="md" loading={pending && busy === "blocked"} onClick={() => run("blocked", blockSlot)}>
            {t("block_action")}
          </Button>
          <Button variant="clayOutline" size="md" loading={pending && busy === "deleted"} onClick={() => run("deleted", deleteSlot)}>
            {t("delete_action")}
          </Button>
        </div>
      ) : null}
      {slot.state === "blocked" ? (
        <Button variant="ghost" size="md" loading={pending && busy === "unblocked"} onClick={() => run("unblocked", unblockSlot)}>
          {t("unblock_action")}
        </Button>
      ) : null}
      {protectedSlot ? (
        <>
          <p className="m-0 text-caption text-ink-2">{t("error.protected")}</p>
          <Button variant="ghost" size="md" href="/pro/bookings">
            {t("open_booking_link")}
          </Button>
        </>
      ) : null}
      <div aria-live="assertive">{refusal ? <RefusalMessage refusal={refusal} /> : null}</div>
    </section>
  );
}
