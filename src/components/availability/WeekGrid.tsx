"use client";

import type { RefObject } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import type { Locale } from "@/i18n/routing";
import type { SlotView, WeekView } from "@/lib/availability/slot-actions";
import { cairoMinutesOfDay, cairoWallClockToUtc, formatDate, formatTime, formatTimeRange, formatWeekday, dayNoon, type CairoDay } from "@/lib/time";
import { endsAt, GRID_FIRST_HOUR, GRID_LAST_HOUR, HALF_HOURS, isDayOff, slotRows, slotsOnDay, timeValue, closuresOnDay } from "./model";
import { StateLabel } from "./StateLabel";

type Props = {
  week: WeekView;
  days: CairoDay[];
  todayKey: string;
  /** The day the one-day list shows on a phone. */
  selectedDayKey: string;
  selectedSlotId: string | null;
  loading: boolean;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onToday: () => void;
  onSelectDay: (dayKey: string) => void;
  onPickSlot: (slot: SlotView, trigger: HTMLElement) => void;
  onPickEmpty: (dayKey: string, time: string, trigger: HTMLElement) => void;
  onAddTime: (trigger: HTMLElement) => void;
  /** The element focus goes back to when the panel closes without a trigger to return to. */
  gridRef: RefObject<HTMLElement | null>;
};

/** A cell that looks like a state without colour alone: icon plus text, plus a different border. */
const BLOCK_STYLE: Record<SlotView["state"], string> = {
  open: "border-2 border-dashed border-sage bg-mint text-deep",
  blocked: "border border-field bg-idle-bg text-idle-fg",
  held: "border-s-4 border-clay bg-review-bg text-review-fg",
  confirmed: "bg-primary text-white",
};
const BLOCK_ICON: Record<SlotView["state"], string> = { open: "event_available", blocked: "block", held: "hourglass_top", confirmed: "check_circle" };

/**
 * The week grid (G50, approved 2026-12-23). From 768 up: seven day columns with one 44px row per half hour, slots drawn by
 * their start time, empty rows that fill the form when pressed (a pointer shortcut; the form and the slot buttons are the
 * keyboard path). Below 768: a day strip and that day's slots as a list. Both views come from the same data.
 * Layout from design/screens/admin-availability.dc.html; no markup was copied.
 */
export function WeekGrid({ week, days, todayKey, selectedDayKey, selectedSlotId, loading, onPrevWeek, onNextWeek, onToday, onSelectDay, onPickSlot, onPickEmpty, onAddTime, gridRef }: Props) {
  const t = useTranslations();
  const locale = useLocale() as Locale;
  const first = days[0];
  const last = days[6];
  const range = `${formatDate(dayNoon(first), locale)} – ${formatDate(dayNoon(last), locale)}`;
  const isCurrentWeek = days.some((d) => d.key === todayKey);
  const hours = Array.from({ length: GRID_LAST_HOUR - GRID_FIRST_HOUR }, (_, i) => GRID_FIRST_HOUR + i);
  const selectedDay = days.find((d) => d.key === selectedDayKey) ?? first;

  const nav = (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" aria-label={t("ui.prevWeek")} disabled={loading} onClick={onPrevWeek} className="focus-ring inline-flex size-touch shrink-0 items-center justify-center rounded-pill border border-field bg-white text-deep disabled:border-line disabled:bg-sand disabled:text-ink-3">
        <Icon name="chevron_left" />
      </button>
      <strong data-testid="week-range" className="order-first w-full text-center text-body md:order-none md:w-auto md:min-w-48">
        {range}
      </strong>
      <button type="button" aria-label={t("ui.nextWeek")} disabled={loading} onClick={onNextWeek} className="focus-ring inline-flex size-touch shrink-0 items-center justify-center rounded-pill border border-field bg-white text-deep disabled:border-line disabled:bg-sand disabled:text-ink-3">
        <Icon name="chevron_right" />
      </button>
      {!isCurrentWeek ? (
        <Button variant="ghost" size="md" onClick={onToday}>
          {t("ui.today")}
        </Button>
      ) : null}
    </div>
  );

  return (
    <section ref={gridRef} tabIndex={-1} aria-label={t("ui.weekRegion")} aria-busy={loading || undefined} className="flex min-w-0 flex-col gap-4 outline-none">
      {nav}

      {/* Phone: one day at a time (G50). */}
      <div className="flex flex-col gap-4 md:hidden" data-testid="day-agenda">
        <div role="group" aria-label={t("ui.weekRegion")} className="flex gap-2 overflow-x-auto pb-1">
          {days.map((d) => {
            const sel = d.key === selectedDay.key;
            const off = isDayOff(week, d);
            return (
              <button
                key={d.key}
                type="button"
                aria-pressed={sel}
                aria-current={d.key === todayKey ? "date" : undefined}
                data-day={d.key}
                onClick={() => onSelectDay(d.key)}
                className={`focus-ring flex min-h-touch min-w-touch shrink-0 flex-col items-center justify-center gap-1 rounded-input border px-3 py-2 text-center ${sel ? "border-primary bg-primary text-white" : "border-field bg-white text-ink"}`}
              >
                <small className="text-caption">{formatWeekday(d, locale)}</small>
                <b className="text-card font-semibold">{d.day}</b>
                {off ? <em className={`rounded-pill px-2 text-caption not-italic ${sel ? "bg-deep text-white" : "bg-idle-bg text-idle-fg"}`}>{t("ui.dayOff")}</em> : null}
              </button>
            );
          })}
        </div>
        <h2 className="text-card font-semibold text-ink">{formatDate(dayNoon(selectedDay), locale)}</h2>
        {isDayOff(week, selectedDay) ? <p className="m-0 rounded-small bg-idle-bg px-3 py-2 text-caption text-idle-fg">{t("ui.dayOff")}</p> : null}
        {slotsOnDay(week, selectedDay.key).length === 0 ? (
          <p className="m-0 text-ui text-ink-2">{t("availability.legend_none")}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {slotsOnDay(week, selectedDay.key).map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  data-slot-id={s.id}
                  data-state={s.state}
                  aria-pressed={selectedSlotId === s.id}
                  onClick={(e) => onPickSlot(s, e.currentTarget)}
                  className={`focus-ring flex min-h-touch w-full items-center gap-3 rounded-input px-4 py-2 text-start ${BLOCK_STYLE[s.state]}`}
                >
                  <Icon name={BLOCK_ICON[s.state]} />
                  <span dir="ltr" className="font-semibold">{formatTimeRange(s.startsAt, endsAt(s), locale)}</span>
                  <span className="ms-auto text-caption">
                    <StateLabel state={s.state} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <Button icon="add" data-add-time onClick={(e) => onAddTime(e.currentTarget)}>
          {t("availability.add_slot_heading")}
        </Button>
      </div>

      {/* From 768: the full week (G50). Inside its own card it scrolls sideways before a column gets too narrow. */}
      <div className="hidden overflow-x-auto rounded-card border border-line bg-white md:block" data-testid="week-grid">
        <div className="min-w-176">
          <div className="grid" style={{ gridTemplateColumns: "4.5rem repeat(7, minmax(0, 1fr))" }}>
            <div className="border-b border-line" />
            {days.map((d) => {
              const off = isDayOff(week, d);
              const count = slotsOnDay(week, d.key).length;
              return (
                <div key={d.key} data-day-head={d.key} className="flex flex-col items-center gap-1 border-b border-s border-line px-1 py-3 text-center">
                  <strong className="text-caption font-semibold">{formatWeekday(d, locale)}</strong>
                  <span className={`inline-flex size-8 items-center justify-center rounded-pill text-card font-semibold ${d.key === todayKey ? "bg-primary text-white" : ""}`}>{d.day}</span>
                  {off ? <span className="rounded-pill bg-idle-bg px-2 text-caption text-idle-fg">{t("ui.dayOff")}</span> : count > 0 ? <span className="text-caption text-ink-3">{t("ui.slots", { count })}</span> : null}
                </div>
              );
            })}
          </div>
          <div className="grid" style={{ gridTemplateColumns: "4.5rem repeat(7, minmax(0, 1fr))" }}>
            <div aria-hidden="true">
              {hours.map((h) => (
                <div key={h} className="flex h-touch items-start justify-center text-caption text-ink-3" style={{ height: "calc(var(--h-touch) * 2)" }}>
                  <span dir="ltr" className="-translate-y-2 whitespace-nowrap">{formatTime(cairoWallClockToUtc(first, h, 0), locale)}</span>
                </div>
              ))}
            </div>
            {days.map((d) => {
              const off = isDayOff(week, d);
              return (
                <div key={d.key} data-day-col={d.key} className="relative border-s border-line" style={{ height: `calc(var(--h-touch) * ${HALF_HOURS})` }}>
                  {off ? (
                    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 flex items-start justify-center bg-idle-bg pt-3 text-caption text-idle-fg">
                      {t("ui.dayOff")}
                    </div>
                  ) : null}
                  {closuresOnDay(week, d.key)
                    .filter((c) => !c.wholeDay && c.startsAt && c.endsAt)
                    .map((c) => {
                      const from = (cairoMinutesOfDay(c.startsAt as string) - GRID_FIRST_HOUR * 60) / 30;
                      const rows = (new Date(c.endsAt as string).getTime() - new Date(c.startsAt as string).getTime()) / 1_800_000;
                      return <div key={c.id} aria-hidden="true" className="pointer-events-none absolute inset-x-0 z-0 bg-idle-bg" style={{ top: `calc(var(--h-touch) * ${from})`, height: `calc(var(--h-touch) * ${rows})` }} />;
                    })}
                  {/* Empty half-hour rows: a pointer shortcut that fills the form. Not in the tab order; the form is the keyboard path. */}
                  <div className="absolute inset-0 z-0">
                    {Array.from({ length: HALF_HOURS }, (_, i) => {
                      const minute = GRID_FIRST_HOUR * 60 + i * 30;
                      return (
                        <button
                          key={i}
                          type="button"
                          tabIndex={-1}
                          aria-hidden="true"
                          data-cell={`${d.key}T${timeValue(minute)}`}
                          onClick={(e) => onPickEmpty(d.key, timeValue(minute), e.currentTarget)}
                          className="block h-touch w-full cursor-pointer border-0 border-b border-line bg-transparent p-0 force-hover:bg-sand"
                        />
                      );
                    })}
                  </div>
                  {slotsOnDay(week, d.key).map((s) => {
                    const { top, rows } = slotRows(s);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        data-slot-id={s.id}
                        data-state={s.state}
                        aria-pressed={selectedSlotId === s.id}
                        onClick={(e) => onPickSlot(s, e.currentTarget)}
                        className={`focus-ring absolute inset-x-1 z-10 flex flex-col items-center justify-center overflow-hidden rounded-small px-1 text-center text-caption ${BLOCK_STYLE[s.state]}`}
                        style={{ top: `calc(var(--h-touch) * ${top})`, height: `calc(var(--h-touch) * ${rows})` }}
                      >
                        <span className="sr-only">{formatDate(s.startsAt, locale)}, {formatTimeRange(s.startsAt, endsAt(s), locale)}, </span>
                        <span className="flex items-center gap-1">
                          <Icon name={BLOCK_ICON[s.state]} />
                          <span dir="ltr" className="whitespace-nowrap">{formatTime(s.startsAt, locale)}</span>
                        </span>
                        <span className={rows >= 2 ? "[overflow-wrap:anywhere]" : "sr-only"}>
                          <StateLabel state={s.state} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

