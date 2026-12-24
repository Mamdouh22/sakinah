"use client";

import { useRef, useState, type MouseEvent } from "react";
import { useTranslations } from "next-intl";
import type { ClosuresPageView, OwnClosureView } from "@/lib/availability/closure-actions";
import { AddClosureForm } from "./AddClosureForm";
import { ClosuresList } from "./ClosuresList";
import { sortClosures } from "./closures-model";
import { WeeklyDayOffControl } from "./WeeklyDayOffControl";

type Props = { initial: ClosuresPageView; todayKey: string };

/**
 * Holds the weekly days off and the upcoming closures and everything that changes them. Each action's answer updates this
 * state, so nothing reloads. Focus after every action goes somewhere real and visible, never to the page body:
 *   - a weekly toggle: stays on the pressed toggle;
 *   - add: back to the form's first control, where the next one is added (the same rule as the add-time form);
 *   - remove: to the next row's Remove button, else the previous one, else the add form's first control.
 * A polite live region announces each success; refusals are announced by their own alert regions.
 */
export function ClosuresBoard({ initial, todayKey }: Props) {
  const t = useTranslations("closures");
  const [weekdays, setWeekdays] = useState(initial.weekdays);
  const [closures, setClosures] = useState(initial.closures);
  const [notice, setNotice] = useState("");
  const formRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  /** The form's first control: where the next day off or block is added from. */
  const focusForm = () => formRef.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.focus();

  const skipToForm = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    focusForm();
    formRef.current?.scrollIntoView({ block: "nearest" });
  };

  const onAdded = (closure: OwnClosureView) => {
    setClosures((list) => sortClosures([...list.filter((c) => c.id !== closure.id), closure]));
    setNotice(t("done_added"));
    requestAnimationFrame(focusForm);
  };

  const onRemoved = (id: string) => {
    const index = closures.findIndex((c) => c.id === id);
    const rest = closures.filter((c) => c.id !== id);
    const nextId = (rest[index] ?? rest[index - 1])?.id;
    setClosures(rest);
    setNotice(t("done_removed"));
    requestAnimationFrame(() => {
      const target = nextId ? listRef.current?.querySelector<HTMLElement>(`[data-remove-id="${nextId}"]`) : null;
      if (target) target.focus();
      else focusForm();
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <a
        href="#add-closure-form"
        data-shell="skip"
        onClick={skipToForm}
        className="focus-ring sr-only rounded-pill bg-white px-4 py-2 text-ui focus:not-sr-only focus:fixed focus:start-4 focus:top-2 focus:z-20"
      >
        {t("skip_to_form")}
      </a>
      <div role="status" aria-live="polite" data-testid="notice">
        {notice ? (
          <p className="m-0 flex items-center gap-3 rounded-input bg-ok-bg px-4 py-3 text-ui text-ok-fg">
            <span aria-hidden="true" className="material-symbols-outlined">check_circle</span>
            {notice}
          </p>
        ) : null}
      </div>
      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <WeeklyDayOffControl
            weekdays={weekdays}
            todayKey={todayKey}
            onSaved={(next) => {
              setWeekdays(next);
              setNotice(t("done_weekly_saved"));
            }}
          />
          <div ref={listRef}>
            <ClosuresList closures={closures} onRemoved={onRemoved} />
          </div>
        </div>
        <div ref={formRef} data-testid="add-closure-panel" className="min-w-0 self-start rounded-card border border-line bg-white p-5 xl:sticky xl:top-6">
          <AddClosureForm todayKey={todayKey} onAdded={onAdded} />
        </div>
      </div>
    </div>
  );
}
