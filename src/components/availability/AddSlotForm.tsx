"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useHydrated } from "@/components/auth/use-hydrated";
import { Button } from "@/components/ui/Button";
import { Dropdown } from "@/components/ui/Dropdown";
import { Field } from "@/components/ui/Field";
import type { Locale } from "@/i18n/routing";
import { addSlot } from "@/lib/availability/actions";
import type { SlotView } from "@/lib/availability/slot-actions";
import { formatDate, dayNoon, type CairoDay } from "@/lib/time";
import { RefusalMessage, type Refusal } from "./Refusal";

type Props = {
  /** The seven days on show: the day list offers these. */
  days: CairoDay[];
  defaultDay: string;
  /** "HH:MM" or "" when no time was picked on the grid. */
  defaultTime: string;
  onAdded: (slot: SlotView) => void;
  /** Hide the heading when a dialog already shows it. */
  showHeading?: boolean;
};

/**
 * The add-time form (FR-001, design `admin-availability.dc.html` side card). It sends only the typed day, time and duration;
 * the account comes from the session. Whether a time is allowed (window, step, duration, past, day off, overlap) is decided
 * on the server by the shared rules, and the answer is shown here, announced at once. Nothing is checked twice in the browser.
 */
export function AddSlotForm({ days, defaultDay, defaultTime, onAdded, showHeading = true }: Props) {
  const t = useTranslations("availability");
  const locale = useLocale() as Locale;
  const ready = useHydrated();
  const [day, setDay] = useState(defaultDay);
  const [time, setTime] = useState(defaultTime);
  const [duration, setDuration] = useState("60");
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement | null>(null);

  // The button is natively disabled while it saves, and a browser drops focus from a disabled button. After a refusal, put
  // focus back on it, so a keyboard user stays where they were and hears the refusal.
  useEffect(() => {
    if (!pending && refusal && document.activeElement === document.body) formRef.current?.querySelector<HTMLElement>("button[type=submit]")?.focus();
  }, [pending, refusal]);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setRefusal(null);
    const [h, m] = time.split(":");
    const hour = h === undefined || h === "" ? null : Number(h);
    const minute = m === undefined || m === "" ? null : Number(m);
    startTransition(async () => {
      const result = await addSlot({ cairoDate: day, hour, minute, durationMinutes: duration.trim() === "" ? null : Number(duration) });
      if (result.ok) onAdded(result.slot);
      else setRefusal(result);
    });
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate data-ready={ready} aria-labelledby={showHeading ? "add-slot-heading" : undefined} className="flex flex-col gap-3">
      {showHeading ? (
        <h2 id="add-slot-heading" className="text-card font-semibold text-ink">
          {t("add_slot_heading")}
        </h2>
      ) : null}
      <Dropdown label={t("field_day")} options={days.map((d) => ({ value: d.key, label: formatDate(dayNoon(d), locale), text: formatDate(dayNoon(d), locale) }))} value={day} onChange={setDay} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("field_start")} type="time" step={900} value={time} onChange={(e) => setTime(e.target.value)} inputClassName="text-start" dir="ltr" required />
        <Field label={t("field_duration")} type="number" inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value)} dir="ltr" required />
      </div>
      <div aria-live="assertive">{refusal ? <RefusalMessage refusal={refusal} /> : null}</div>
      <Button type="submit" loading={pending} disabled={!ready} className="w-full">
        {t("add_slot_submit")}
      </Button>
    </form>
  );
}
