"use client";

import { useId, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";
import type { Locale } from "@/i18n/routing";
import { setWeeklyDaysOff } from "@/lib/availability/actions";
import { formatWeekday, weekOf } from "@/lib/time";
import { ClosureRefusalMessage } from "./ClosureRefusal";
import type { ClosureRefusal } from "./closures-model";

type Props = {
  weekdays: number[];
  todayKey: string;
  /** The server's answer: the set that is now saved. */
  onSaved: (weekdays: number[]) => void;
};

/**
 * The weekly day off (FR-008, design `admin-availability-slot-web.dc.html`, weekly section). Seven toggle buttons, one per
 * weekday; pressing one sends the full new set and the server decides (FR-009): if it would cover a booked session the whole
 * change is refused, the buttons stay as they were, and the refusal names the dates. Nothing is decided in the browser.
 * Keyboard: each button is a Tab stop, Space or Enter presses it, and focus stays on the pressed button. The button is never
 * `disabled` while it saves (that would drop focus); it is `aria-disabled` and ignores presses until the answer comes back.
 */
export function WeeklyDayOffControl({ weekdays, todayKey, onSaved }: Props) {
  const t = useTranslations("closures");
  const ui = useTranslations("ui");
  const locale = useLocale() as Locale;
  const errorId = useId();
  const [refusal, setRefusal] = useState<ClosureRefusal | null>(null);
  const [pending, startTransition] = useTransition();
  const names = weekOf(`${todayKey}T12:00:00Z`); // index = weekday, Sunday first

  const press = (weekday: number) => {
    if (pending) return;
    setRefusal(null);
    const next = weekdays.includes(weekday) ? weekdays.filter((w) => w !== weekday) : [...weekdays, weekday];
    startTransition(async () => {
      const result = await setWeeklyDaysOff({ weekdays: next });
      if (result.ok) onSaved(result.weekdays);
      else setRefusal(result);
    });
  };

  return (
    <section aria-labelledby="weekly-heading" className="flex flex-col gap-3 rounded-card border border-line bg-white p-5">
      <div className="flex flex-col gap-1">
        <h2 id="weekly-heading" className="text-card font-semibold text-ink">
          {t("weekly_section_heading")}
        </h2>
        <p className="m-0 text-caption text-ink-2">{t("weekly_section_help")}</p>
      </div>
      <div role="group" aria-label={t("weekday_group_aria_label")} aria-describedby={refusal ? errorId : undefined} className="flex flex-wrap gap-2">
        {names.map((day) => {
          const on = weekdays.includes(day.weekday);
          return (
            <button
              key={day.weekday}
              type="button"
              data-weekday={day.weekday}
              aria-pressed={on}
              aria-disabled={pending || undefined}
              onClick={() => press(day.weekday)}
              className={`focus-ring flex min-h-touch min-w-touch items-center justify-center gap-2 rounded-pill border px-4 text-ui font-medium aria-disabled:cursor-wait aria-disabled:opacity-70 ${on ? "border-primary bg-primary text-white" : "border-field bg-white text-ink"}`}
            >
              {on ? <Icon name="check" /> : null}
              <span>{formatWeekday(day, locale)}</span>
              {on ? <span className="sr-only">{ui("dayOff")}</span> : null}
            </button>
          );
        })}
      </div>
      <div aria-live="assertive">{refusal ? <ClosureRefusalMessage refusal={refusal} id={errorId} /> : null}</div>
    </section>
  );
}
