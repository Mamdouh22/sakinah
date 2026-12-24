"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, useTransition, type MouseEvent } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { loadWeek } from "@/lib/availability/actions";
import type { SlotView, WeekView } from "@/lib/availability/slot-actions";
import { cairoDay, shiftWeek, weekOf } from "@/lib/time";
import { AddSlotForm } from "./AddSlotForm";
import { MiniCalendarHeat } from "./MiniCalendarHeat";
import { addSorted, removeSlot, slotDayKey, weekStartOf, type Selection } from "./model";
import { SlotDetailPanel, type SlotChange } from "./SlotDetailPanel";
import { WeekGrid } from "./WeekGrid";

const DESKTOP = "(min-width: 768px)";
const subscribe = (notify: () => void) => {
  const query = window.matchMedia(DESKTOP);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};
/** True from 768 up. False on the server, so the page first renders the phone layout and the panel appears once the browser knows its width. */
const useWide = () => useSyncExternalStore(subscribe, () => window.matchMedia(DESKTOP).matches, () => false);

type Props = { initialWeek: WeekView; todayKey: string };

/**
 * Holds the week on screen and everything that changes it. Add, delete, block and unblock update this state from the
 * action's answer, so nothing reloads (SC-001); a previous or next week asks the server for that week. From 768 the form and
 * the selected time sit in a side panel (below the grid under 1280); on a phone they open in a bottom sheet (G50).
 */
export function AvailabilityBoard({ initialWeek, todayKey }: Props) {
  const t = useTranslations("availability");
  const wide = useWide();
  const [week, setWeek] = useState(initialWeek);
  const [selection, setSelection] = useState<Selection>(null);
  const [dayKey, setDayKey] = useState(todayKey);
  const [notice, setNotice] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  /** The heat month (FR-018): shown on request, and read again whenever a time is added, deleted, blocked or unblocked. */
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [version, setVersion] = useState(0);
  const [loading, startLoading] = useTransition();
  const trigger = useRef<HTMLElement | null>(null);
  const gridRef = useRef<HTMLElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const days = weekOf(`${week.weekStart}T12:00:00Z`);
  const slot = selection?.kind === "slot" ? week.slots.find((s) => s.id === selection.id) : undefined;

  const close = useCallback(() => {
    setSelection(null);
    // Back to the cell or row that opened the panel; if it is gone (a deleted slot), to the grid itself.
    requestAnimationFrame(() => {
      const el = trigger.current;
      (el && el.isConnected ? el : gridRef.current)?.focus();
    });
  }, []);

  const goTo = (weekStart: string, keepDay?: string) =>
    startLoading(async () => {
      const result = await loadWeek({ weekStart });
      if (!result.ok) {
        setLoadFailed(true);
        return;
      }
      setLoadFailed(false);
      setWeek(result.week);
      setSelection(null);
      setDayKey(keepDay && weekOf(`${result.week.weekStart}T12:00:00Z`).some((d) => d.key === keepDay) ? keepDay : result.week.weekStart);
    });
  const currentStart = weekOf(`${todayKey}T12:00:00Z`)[0].key;
  const step = (n: number) => goTo(shiftWeek(cairoDay(`${week.weekStart}T12:00:00Z`), n).key);

  // On a screen where the panel sits below the grid, bring it into view when it opens.
  useEffect(() => {
    if (selection && wide) panelRef.current?.scrollIntoView({ block: "nearest" });
  }, [selection, wide]);

  /** The visible control a keyboard user can add the next time from: the form's start time beside the grid, or the "Add available time" button on a phone. */
  const addTarget = (): HTMLElement | null =>
    wide ? panelRef.current?.querySelector<HTMLElement>('input[type="time"]') ?? null : gridRef.current?.querySelector<HTMLElement>("[data-add-time]") ?? null;

  /** The skip link: from the top of the page straight to the add form, past every time in the week. */
  const skipToForm = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    const el = wide ? panelRef.current?.querySelector<HTMLElement>("input, button, [role=combobox]") : addTarget();
    el?.focus();
    el?.scrollIntoView({ block: "nearest" });
  };

  const onAdded = (added: SlotView) => {
    setWeek((w) => (days.some((d) => d.key === slotDayKey(added)) ? addSorted(w, added) : w));
    setDayKey(slotDayKey(added));
    setNotice(t("done_added"));
    setVersion((v) => v + 1);
    setSelection(null);
    // Never back to the grid cell (it is hidden from screen readers) or the grid itself: to where the next time is added.
    requestAnimationFrame(() => addTarget()?.focus());
  };
  const onChanged = (change: SlotChange, changed: SlotView) => {
    setWeek((w) => (change === "deleted" ? removeSlot(w, changed.id) : addSorted(w, changed)));
    setNotice(t(change === "deleted" ? "done_deleted" : change === "blocked" ? "done_blocked" : "done_unblocked"));
    setVersion((v) => v + 1);
    setSelection(null);
    // Block and unblock: stay on the time's own button, now showing its new state. Delete: it is gone, so go where the next
    // time is added (the same place as after an add). The grid and its hidden cells are never the target.
    requestAnimationFrame(() => {
      const own = change === "deleted" ? undefined : [...(gridRef.current?.querySelectorAll<HTMLElement>(`[data-slot-id="${changed.id}"]`) ?? [])].find((el) => el.getClientRects().length > 0);
      const go = () => (own?.isConnected ? own : addTarget())?.focus();
      go();
      // A sheet that is closing hands focus back to what opened it; if that was the deleted time, focus ends up on the page: try again.
      setTimeout(() => {
        if (document.activeElement === document.body) go();
      }, 100);
    });
  };

  /** A day pressed in the heat month: that day, in its week. Nothing is decided here; it only moves the view. */
  const pickFromCalendar = (key: string) => {
    if (days.some((d) => d.key === key)) setDayKey(key);
    else goTo(weekStartOf(key).key, key);
  };

  const startForm = (key: string, time: string, el: HTMLElement) => {
    trigger.current = el;
    setNotice("");
    setSelection({ kind: "new", dayKey: key, time });
  };

  const form = (showHeading: boolean) => {
    const sel = selection?.kind === "new" ? selection : null;
    const day = sel?.dayKey ?? dayKey;
    return <AddSlotForm key={`${day}|${sel?.time ?? ""}`} days={days} defaultDay={days.some((d) => d.key === day) ? day : days[0].key} defaultTime={sel?.time ?? ""} onAdded={onAdded} showHeading={showHeading} />;
  };
  const detail = (showHeading: boolean) => slot && <SlotDetailPanel key={slot.id} slot={slot} onClose={close} onChanged={onChanged} onStale={() => goTo(week.weekStart, dayKey)} showHeading={showHeading} />;

  return (
    <div className="flex flex-col gap-4">
      <a
        href="#add-slot-form"
        data-shell="skip"
        onClick={skipToForm}
        className="focus-ring sr-only rounded-pill bg-white px-4 py-2 text-ui focus:not-sr-only focus:fixed focus:start-4 focus:top-2 focus:z-20"
      >
        {t("skip_to_form")}
      </a>
      <div>
        <Button variant="ghost" size="md" icon="calendar_month" aria-expanded={calendarOpen} aria-controls="mini-calendar" data-testid="calendar-toggle" onClick={() => setCalendarOpen((open) => !open)}>
          {t("view_calendar_button")}
        </Button>
      </div>
      {calendarOpen ? (
        <div id="mini-calendar">
          <MiniCalendarHeat todayKey={todayKey} selectedDayKey={dayKey} version={version} onPick={pickFromCalendar} />
        </div>
      ) : null}
      <div role="status" aria-live="polite" data-testid="notice">
        {notice ? (
          <p className="m-0 flex items-center gap-3 rounded-input bg-ok-bg px-4 py-3 text-ui text-ok-fg">
            <span aria-hidden="true" className="material-symbols-outlined">check_circle</span>
            {notice}
          </p>
        ) : null}
      </div>
      {loadFailed ? <p role="alert" className="m-0 rounded-small bg-bad-bg px-3 py-2 text-caption text-bad-fg">{t("error.invalid")}</p> : null}

      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <WeekGrid
          week={week}
          days={days}
          todayKey={todayKey}
          selectedDayKey={dayKey}
          selectedSlotId={slot?.id ?? null}
          loading={loading}
          onPrevWeek={() => step(-1)}
          onNextWeek={() => step(1)}
          onToday={() => goTo(currentStart, todayKey)}
          onSelectDay={(k) => setDayKey(k)}
          onPickSlot={(s, el) => {
            trigger.current = el;
            setNotice("");
            setSelection({ kind: "slot", id: s.id });
          }}
          onPickEmpty={startForm}
          onAddTime={(el) => startForm(dayKey, "", el)}
          gridRef={gridRef}
        />

        {wide ? (
          <aside ref={panelRef} className="min-w-0 self-start rounded-card border border-line bg-white p-5 xl:sticky xl:top-6" data-testid="side-panel">
            {slot ? detail(true) : form(true)}
          </aside>
        ) : null}
      </div>

      {!wide ? (
        <Dialog open={selection !== null} onClose={() => selection && close()} title={slot ? t("selected_time_heading") : t("add_slot_heading")}>
          {selection ? (slot ? detail(false) : form(false)) : null}
        </Dialog>
      ) : null}
    </div>
  );
}
