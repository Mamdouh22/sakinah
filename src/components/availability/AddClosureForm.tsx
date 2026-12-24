"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useHydrated } from "@/components/auth/use-hydrated";
import { Button } from "@/components/ui/Button";
import { Dropdown } from "@/components/ui/Dropdown";
import { Field } from "@/components/ui/Field";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import type { Locale } from "@/i18n/routing";
import { addClosure } from "@/lib/availability/actions";
import type { OwnClosureView } from "@/lib/availability/closure-actions";
import { formatDate, dayNoon } from "@/lib/time";
import { CLOSURE_REASON_MAX } from "@/lib/validation/limits";
import { ClosureRefusalMessage } from "./ClosureRefusal";
import { offeredDays, type ClosureRefusal } from "./closures-model";

type Props = {
  todayKey: string;
  onAdded: (closure: OwnClosureView) => void;
};

const parse = (value: string): number | null => {
  const [h, m] = value.split(":");
  return h === undefined || h === "" || m === undefined || m === "" ? null : Number(h) * 100 + Number(m);
};

/**
 * The add form (FR-010, design `admin-availability-slot-web.dc.html` side card): a whole day or part of a day, the day, the
 * range for a part day, and an optional private reason. It sends only what was typed; the account comes from the session.
 * Whether it is allowed (shape, reason length, and above all a booked session inside the range, FR-011) is decided on the
 * server by the shared rules, and the answer is announced at once. Nothing is checked twice in the browser.
 * The day list is one Dropdown; it sits in the page, not in a scrolling sheet, so the list scrolls into view by itself.
 */
export function AddClosureForm({ todayKey, onAdded }: Props) {
  const t = useTranslations("closures");
  const common = useTranslations("availability");
  const locale = useLocale() as Locale;
  const ready = useHydrated();
  const days = offeredDays(todayKey);
  const [type, setType] = useState<"day" | "range">("day");
  const [day, setDay] = useState(days[0].key);
  const [from, setFrom] = useState("10:00");
  const [to, setTo] = useState("11:00");
  const [reason, setReason] = useState("");
  const [refusal, setRefusal] = useState<ClosureRefusal | null>(null);
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement | null>(null);

  // The button is natively disabled while it saves, and a browser drops focus from a disabled button. After a refusal, put
  // focus back on it, so a keyboard user stays where they were and hears the refusal, instead of starting over from the page top.
  useEffect(() => {
    if (!pending && refusal && document.activeElement === document.body) formRef.current?.querySelector<HTMLElement>("button[type=submit]")?.focus();
  }, [pending, refusal]);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setRefusal(null);
    const start = parse(from);
    const end = parse(to);
    const range = type === "range";
    startTransition(async () => {
      const result = await addClosure({
        cairoDate: day,
        wholeDay: !range,
        reason,
        ...(range ? { startHour: start === null ? null : Math.floor(start / 100), startMinute: start === null ? null : start % 100, endHour: end === null ? null : Math.floor(end / 100), endMinute: end === null ? null : end % 100 } : {}),
      });
      if (result.ok) {
        setReason("");
        onAdded(result.closure);
      } else setRefusal(result);
    });
  }

  return (
    <form ref={formRef} id="add-closure-form" onSubmit={onSubmit} noValidate data-ready={ready} aria-labelledby="add-closure-heading" className="flex flex-col gap-3">
      <h2 id="add-closure-heading" className="text-card font-semibold text-ink">
        {t("add_heading")}
      </h2>
      <SegmentedControl
        label={t("add_heading")}
        options={[
          { value: "day", label: t("type_whole_day_tab") },
          { value: "range", label: t("type_part_day_tab") },
        ]}
        value={type}
        onChange={(v) => setType(v === "range" ? "range" : "day")}
        className="self-start"
      />
      <Dropdown label={common("field_day")} options={days.map((d) => ({ value: d.key, label: formatDate(dayNoon(d), locale), text: formatDate(dayNoon(d), locale) }))} value={day} onChange={setDay} />
      {type === "range" ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("field_from")} type="time" step={900} value={from} onChange={(e) => setFrom(e.target.value)} inputClassName="text-start" dir="ltr" required />
          <Field label={t("field_to")} type="time" step={900} value={to} onChange={(e) => setTo(e.target.value)} inputClassName="text-start" dir="ltr" required />
        </div>
      ) : null}
      <Field label={t("reason_label")} type="text" maxLength={CLOSURE_REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} autoComplete="off" />
      <div aria-live="assertive">{refusal ? <ClosureRefusalMessage refusal={refusal} /> : null}</div>
      <Button type="submit" loading={pending} disabled={!ready} className="w-full">
        {common("add_closure_button")}
      </Button>
    </form>
  );
}
