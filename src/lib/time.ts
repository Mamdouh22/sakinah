/**
 * Times are stored as UTC instants and shown in Africa/Cairo, resolved by zone name through the
 * platform's time zone database (Egypt observes daylight saving time). No date library.
 * data-model.md `Cairo calendar day.date`, `Cairo calendar day.weekStart` (Sunday).
 */
import type { Locale } from "@/i18n/routing";

export const CAIRO = "Africa/Cairo";

/** A UTC instant: a Date, epoch milliseconds, or an ISO string with a zone designator. */
export type Instant = Date | number | string;

export type CairoDay = {
  year: number;
  month: number; // 1 to 12
  day: number;
  /** "YYYY-MM-DD" */
  key: string;
  /** 0 = Sunday */
  weekday: number;
};

const toDate = (i: Instant) => (i instanceof Date ? i : new Date(i));

const dayParts = new Intl.DateTimeFormat("en-US", {
  timeZone: CAIRO,
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

function makeDay(year: number, month: number, day: number): CairoDay {
  // Normalise overflow (day 32, month 13) through UTC arithmetic on the calendar date only.
  const d = new Date(Date.UTC(year, month - 1, day));
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  const dd = d.getUTCDate();
  return {
    year: y,
    month: m,
    day: dd,
    key: `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(dd).padStart(2, "0")}`,
    weekday: d.getUTCDay(),
  };
}

/** The Cairo calendar day an instant falls on. */
export function cairoDay(instant: Instant): CairoDay {
  const parts = dayParts.formatToParts(toDate(instant));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return makeDay(get("year"), get("month"), get("day"));
}

/** Calendar days are shifted by calendar arithmetic, never by adding 24 hours. */
export function shiftDays(day: CairoDay, n: number): CairoDay {
  return makeDay(day.year, day.month, day.day + n);
}

/** Seven Cairo days of the week containing the instant, starting on Sunday. */
export function weekOf(instant: Instant): CairoDay[] {
  const today = cairoDay(instant);
  const start = shiftDays(today, -today.weekday);
  return Array.from({ length: 7 }, (_, i) => shiftDays(start, i));
}

export function shiftWeek(day: CairoDay, n: number): CairoDay {
  return shiftDays(day, 7 * n);
}

/** Noon UTC of a calendar day always falls on that same date in Cairo (UTC+2 or UTC+3). */
export function dayNoon(day: CairoDay): Date {
  return new Date(Date.UTC(day.year, day.month - 1, day.day, 12));
}

const intlLocale = (locale: Locale) => (locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB-u-nu-latn");

const tidy = (s: string) =>
  s
    .replace(/[  ]/g, " ")
    .replace(/[؜‎‏]/g, "")
    .replace(/،/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Arabic "الثلاثاء 10 نوفمبر". English "Tuesday, 10 November". Western digits. */
export function formatDate(instant: Instant, locale: Locale): string {
  return tidy(
    new Intl.DateTimeFormat(intlLocale(locale), { timeZone: CAIRO, weekday: "long", day: "numeric", month: "long" }).format(toDate(instant)),
  );
}

/** Weekday name of a Cairo calendar day. */
export function formatWeekday(day: CairoDay, locale: Locale): string {
  return tidy(new Intl.DateTimeFormat(intlLocale(locale), { timeZone: CAIRO, weekday: "long" }).format(dayNoon(day)));
}

/** 12-hour time: Arabic "10:00 ص", English "10:00 AM". */
export function formatTime(instant: Instant, locale: Locale): string {
  const t = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-US-u-nu-latn", {
    timeZone: CAIRO,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(toDate(instant));
  return tidy(t).replace(/\b(am|pm)\b/i, (m) => m.toUpperCase());
}

/** "10:00 ص – 10:50 ص" with an en dash. */
export function formatTimeRange(start: Instant, end: Instant, locale: Locale): string {
  return `${formatTime(start, locale)} – ${formatTime(end, locale)}`;
}
