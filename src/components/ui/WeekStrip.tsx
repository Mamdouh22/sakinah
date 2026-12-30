"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cairoDay, formatWeekday, shiftWeek, weekOf, type CairoDay, type Instant } from "@/lib/time";
import type { Locale } from "@/i18n/routing";
import { Icon } from "./Icon";

export type DayInfo = { state: "open" | "full" | "off"; slots?: number };

type Props = {
  locale: Locale;
  /** The current moment; the first week shown is the week that contains it. */
  now: Instant;
  selected?: string; // "YYYY-MM-DD"
  onSelect?: (key: string) => void;
  dayInfo: (day: CairoDay) => DayInfo;
  labels: { prev: string; next: string; full: string; off: string; today: string; slots: (count: number) => string; region: string };
  className?: string;
  compact?: boolean;
  weekOffset?: number;
  maxOffset?: number;
  onWeekChange?: (offset: number) => void;
};

/**
 * Seven Sunday-start tiles. Past days, full days and days off cannot be selected.
 * Arrows move one week; the previous arrow is disabled on the first week. Below 768 the strip
 * scrolls inside its own container and the selected tile is kept in view. Discovery's compact variant
 * keeps all seven tiles on screen, with arrows above them and count dots below 768px.
 */
export function WeekStrip({ locale, now, selected, onSelect, dayInfo, labels, className = "", compact = false, weekOffset, maxOffset, onWeekChange }: Props) {
  const today = useMemo(() => cairoDay(now), [now]);
  const [localOffset, setOffset] = useState(0);
  const offset = weekOffset ?? localOffset;
  const changeWeek = (value: number) => { setOffset(value); onWeekChange?.(value); };
  const [pick, setPick] = useState(selected);
  const sel = selected ?? pick;
  const days = useMemo(() => weekOf(shiftWeek(today, offset).key + "T12:00:00Z"), [today, offset]);
  const selectedRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [sel, offset]);

  return (
    <div role="group" aria-label={labels.region} className={`${compact ? "grid grid-cols-2 items-center gap-y-2 md:flex md:gap-2" : "flex items-center gap-2"} ${className}`}>
      <button
        type="button"
        aria-label={labels.prev}
        disabled={offset === 0}
        onClick={() => changeWeek(Math.max(0, offset - 1))}
        className="focus-ring inline-flex size-touch shrink-0 items-center justify-center rounded-pill border border-field bg-white text-deep disabled:cursor-not-allowed disabled:border-line disabled:bg-sand disabled:text-ink-3"
      >
        <Icon name="chevron_left" />
      </button>
      <div className={compact ? "order-3 col-span-2 grid min-w-0 grid-cols-7 gap-0 md:order-none md:flex md:flex-1 md:gap-2" : "flex min-w-0 flex-1 snap-x gap-2 overflow-x-auto pb-1"}>
        {days.map((d) => {
          const past = d.key < today.key;
          const info = dayInfo(d);
          const blocked = past || info.state !== "open";
          const isToday = d.key === today.key;
          const isSel = d.key === sel && !blocked;
          const pill = past ? null : info.state === "full" ? labels.full : info.state === "off" ? labels.off : info.slots ? labels.slots(info.slots) : null;
          return (
            <button
              key={d.key}
              ref={isSel ? selectedRef : undefined}
              type="button"
              disabled={blocked}
              aria-pressed={isSel}
              aria-current={isToday ? "date" : undefined}
              data-day={d.key}
              data-state={past ? "past" : info.state}
              data-today={isToday || undefined}
              onClick={() => {
                setPick(d.key);
                onSelect?.(d.key);
              }}
              className={`focus-ring flex ${compact ? "min-h-touch min-w-0 px-0 md:min-h-24 md:px-2" : "min-h-24 min-w-touch px-2 md:min-w-20"} flex-1 shrink-0 snap-start flex-col items-center justify-center gap-1 rounded-input border py-2 text-center ${
                isSel
                  ? "border-primary bg-primary text-white"
                  : blocked
                    ? `border-line bg-sand ${past ? "opacity-60" : ""} text-ink-3 cursor-not-allowed`
                    : "border-field bg-white text-ink force-hover:bg-mint"
              }`}
            >
              <small className={`text-caption ${compact ? "w-full truncate" : ""}`}>{formatWeekday(d, locale)}</small>
              <b className={`${compact ? "text-ui md:text-section" : "text-section"} font-semibold ${isToday && !isSel ? "text-primary" : ""}`}>{d.day}</b>
              {pill ? (
                <em className={`${compact ? "sr-only md:not-sr-only" : ""} rounded-pill px-2 text-caption not-italic ${isSel ? "bg-deep text-white" : "bg-mint text-ok-fg"} ${blocked ? "bg-idle-bg text-idle-fg" : ""}`}>
                  {pill}
                </em>
              ) : null}
              {compact && info.slots ? <span aria-hidden="true" className="size-1 rounded-pill bg-current md:hidden" /> : null}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        aria-label={labels.next}
        disabled={maxOffset !== undefined && offset >= maxOffset}
        onClick={() => changeWeek(offset + 1)}
        className="focus-ring inline-flex size-touch shrink-0 items-center justify-center justify-self-end rounded-pill border border-field bg-white text-deep disabled:cursor-not-allowed disabled:border-line disabled:bg-sand disabled:text-ink-3"
      >
        <Icon name="chevron_right" />
      </button>
    </div>
  );
}
