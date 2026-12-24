"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";
import type { Locale } from "@/i18n/routing";
import { loadMonth } from "@/lib/availability/actions";
import { monthOf, shiftMonth, type HeatDay, type MonthView } from "@/lib/availability/month-grid";
import { cairoDay, dayNoon, formatDate, shiftDays } from "@/lib/time";

type Props = {
  todayKey: string;
  /** The day the board is showing; marked as pressed, and the month follows it. */
  selectedDayKey: string;
  /** Changes whenever the professional's slots change, so the tints are read again. */
  version: number;
  /** Pressing a day: the board moves to that day's week. */
  onPick: (dayKey: string) => void;
};

/** Tint by how many slots a day holds. Level 1 is the design system's mint; the other two are its heat tokens. Never colour alone: the count is in the day's name. */
const LEVEL_STYLE = ["bg-sand", "bg-mint", "bg-heat-2", "bg-heat-3"] as const;

const WEEKDAY_NAMES = (locale: Locale) =>
  Array.from({ length: 7 }, (_, i) => {
    // 2026-01-04 is a Sunday.
    const day = cairoDay(new Date(Date.UTC(2026, 0, 4 + i, 12)));
    return new Intl.DateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB-u-nu-latn", { timeZone: "UTC", weekday: "short" }).format(dayNoon(day));
  });

/**
 * The heat month (FR-018): a quick way to see where the week is busy and to jump to a date. A convenience only; it decides
 * nothing. One server read per visible month (never one per day). One tab stop; arrows move by day and week, Home and End
 * to the ends of the week, Page Up and Page Down by month. Each day's name says its date and what it holds, so colour and
 * hatching are never the only signal. Layout from design/screens/admin-availability.dc.html and the design system's
 * "Heat month rules"; no markup was copied.
 */
export function MiniCalendarHeat({ todayKey, selectedDayKey, version, onPick }: Props) {
  const t = useTranslations("availability");
  const locale = useLocale() as Locale;
  const headingId = useId();
  const [month, setMonth] = useState(selectedDayKey.slice(0, 7));
  const [view, setView] = useState<MonthView | null>(null);
  // Which request the last answer was for. Loading is worked out from it, so no state is set at the start of the effect.
  const [answered, setAnswered] = useState<{ request: string; failed: boolean } | null>(null);
  const [focusKey, setFocusKey] = useState(selectedDayKey);
  const [followed, setFollowed] = useState(selectedDayKey);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const pendingFocus = useRef<string | null>(null);

  // The month follows the day the board shows (for example when the next week crosses into a new month). Set while drawing,
  // when the day changed, which is the way React asks for state that comes from a prop.
  if (followed !== selectedDayKey) {
    setFollowed(selectedDayKey);
    setMonth(selectedDayKey.slice(0, 7));
    setFocusKey(selectedDayKey);
  }

  const request = `${month}|${version}`;
  const loading = answered?.request !== request;
  const failed = !loading && answered.failed;

  useEffect(() => {
    let current = true;
    loadMonth({ month }).then(
      (result) => {
        if (!current) return;
        if (result.ok) setView(result.month);
        setAnswered({ request, failed: !result.ok });
      },
      () => {
        if (current) setAnswered({ request, failed: true });
      },
    );
    return () => {
      current = false;
    };
  }, [month, request]);

  // A key press that crossed into another month: once that month is drawn, focus lands on the day it was heading for.
  useEffect(() => {
    if (!pendingFocus.current || view?.month !== month) return;
    const key = pendingFocus.current;
    pendingFocus.current = null;
    gridRef.current?.querySelector<HTMLElement>(`[data-heat-day="${key}"]`)?.focus();
  }, [view, month]);

  const days = view?.days ?? [];
  const rows = Array.from({ length: Math.ceil(days.length / 7) }, (_, i) => days.slice(i * 7, i * 7 + 7));
  const title = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB-u-nu-latn", { timeZone: "UTC", month: "long", year: "numeric" }).format(
    new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1, 12)),
  );
  const names = WEEKDAY_NAMES(locale);
  // The one tab stop: the focused day if it is drawn, else the selected one, today, or the first of the month.
  const stop = [focusKey, selectedDayKey, todayKey].find((k) => days.some((d) => d.key === k)) ?? days.find((d) => d.inMonth)?.key;

  const goMonth = (n: number) => {
    const next = shiftMonth(month, n);
    if (next) setMonth(next);
  };

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const el = (event.target as HTMLElement).closest<HTMLElement>("[data-heat-day]");
    if (!el) return;
    const key = el.dataset.heatDay!;
    const day = cairoDay(`${key}T12:00:00Z`);
    const rtl = getComputedStyle(el).direction === "rtl";
    const step: Record<string, number> = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, ArrowDown: 7, ArrowUp: -7, Home: -day.weekday, End: 6 - day.weekday };
    let target: string | null = null;
    if (event.key in step) target = shiftDays(day, step[event.key]).key;
    else if (event.key === "PageDown" || event.key === "PageUp") {
      const next = shiftMonth(monthOf(day), event.key === "PageDown" ? 1 : -1);
      target = next ? `${next}-${String(Math.min(day.day, 28)).padStart(2, "0")}` : null;
    }
    if (!target) return;
    event.preventDefault();
    setFocusKey(target);
    const inGrid = gridRef.current?.querySelector<HTMLElement>(`[data-heat-day="${target}"]`);
    if (inGrid) inGrid.focus();
    else {
      pendingFocus.current = target;
      setMonth(target.slice(0, 7));
    }
  }

  const nameOf = (d: HeatDay) => {
    const date = formatDate(dayNoon(cairoDay(`${d.key}T12:00:00Z`)), locale);
    if (d.off) return t("calendar_day_off", { date });
    return d.count > 0 ? t("calendar_day_count", { date, count: d.count }) : t("calendar_day_none", { date });
  };

  const navButton = "focus-ring inline-flex size-touch shrink-0 items-center justify-center rounded-pill border border-field bg-white text-deep";
  return (
    <section data-testid="mini-calendar" aria-labelledby={headingId} aria-busy={loading || undefined} className="flex min-w-0 max-w-md flex-col gap-3 rounded-card border border-line bg-white p-2 md:p-5">
      <div className="flex items-center justify-between gap-2">
        <button type="button" aria-label={t("calendar_prev_month")} onClick={() => goMonth(-1)} className={navButton}>
          <Icon name="chevron_left" />
        </button>
        <div className="flex min-w-0 flex-col items-center text-center">
          <h2 id={headingId} className="m-0 text-card text-ink">
            {t("calendar_heading")}
          </h2>
          <span data-testid="calendar-month" className="text-caption text-ink-2">
            {title}
          </span>
        </div>
        <button type="button" aria-label={t("calendar_next_month")} onClick={() => goMonth(1)} className={navButton}>
          <Icon name="chevron_right" />
        </button>
      </div>

      <div role="status" aria-live="polite" className="min-h-0">
        {loading && !view ? <p className="m-0 text-caption text-ink-2">{t("calendar_loading")}</p> : null}
        {failed ? <p role="alert" className="m-0 rounded-small bg-bad-bg px-3 py-2 text-caption text-bad-fg">{t("calendar_load_failed")}</p> : null}
      </div>

      <div ref={gridRef} role="grid" aria-labelledby={headingId} onKeyDown={onKeyDown} className="flex flex-col">
        <div role="row" className="grid grid-cols-7">
          {names.map((name, i) => (
            <span key={i} role="columnheader" className="text-center text-caption text-ink-2">
              {name}
            </span>
          ))}
        </div>
        {rows.map((row) => (
          <div key={row[0].key} role="row" className="grid grid-cols-7">
            {row.map((d) => {
              const selected = d.key === selectedDayKey;
              const tone = selected ? "bg-primary text-white" : d.off ? "day-off-hatch text-ink-2" : `${LEVEL_STYLE[d.level]} ${d.inMonth ? "text-ink" : "text-ink-2"}`;
              return (
                <div key={d.key} role="gridcell" className="min-w-0">
                  <button
                    type="button"
                    data-heat-day={d.key}
                    data-level={d.off ? "off" : d.level}
                    aria-label={nameOf(d)}
                    aria-pressed={selected}
                    aria-current={d.key === todayKey ? "date" : undefined}
                    tabIndex={d.key === stop ? 0 : -1}
                    onFocus={() => setFocusKey(d.key)}
                    onClick={() => onPick(d.key)}
                    className={`focus-ring flex min-h-touch w-full items-center justify-center rounded-small border-2 border-white text-caption ${d.inMonth ? "font-medium" : "font-normal"} ${tone} ${d.key === todayKey && !selected ? "inset-ring-2 inset-ring-primary" : ""}`}
                  >
                    {d.day}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-2 p-0 text-caption text-ink-2">
        {(
          [
            ["bg-mint", "legend_1_2"],
            ["bg-heat-2", "legend_3_4"],
            ["bg-heat-3", "legend_5_plus"],
            ["bg-sand border border-line", "legend_none"],
            ["day-off-hatch", "legend_day_off"],
          ] as const
        ).map(([swatch, key]) => (
          <li key={key} className="flex items-center gap-2">
            <span aria-hidden="true" className={`inline-block size-3 rounded-small ${swatch}`} />
            {t(key)}
          </li>
        ))}
      </ul>
    </section>
  );
}
