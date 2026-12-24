import type { OwnClosureView } from "@/lib/availability/closure-actions";
import { cairoDay, shiftDays, type CairoDay } from "@/lib/time";

/** How many days ahead the add form's day list reaches. It only limits what is offered; the server decides what is allowed. */
export const DAYS_AHEAD = 90;

/** The Cairo days the add form offers, from today on. */
export const offeredDays = (todayKey: string): CairoDay[] => {
  const today = cairoDay(`${todayKey}T12:00:00Z`);
  return Array.from({ length: DAYS_AHEAD }, (_, i) => shiftDays(today, i));
};

/** Soonest first: by day, then by start time; a whole day comes before a part of the same day. Same order as the repository's read. */
export const sortClosures = (list: OwnClosureView[]): OwnClosureView[] =>
  [...list].sort((a, b) => a.cairoDate.localeCompare(b.cairoDate) || (a.startsAt ?? "").localeCompare(b.startsAt ?? ""));

/** What a refusal from a closures action carries. */
export type ClosureRefusal =
  | { code: string }
  | { code: "closure.bookedSlots"; count: number; link: string }
  | { code: "weekday.bookedSlots"; dates: string[] };
