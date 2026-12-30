"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import type { PublicProfessional, PublicSlot } from "@/lib/discovery/view";
import { cairoDay, formatDate, formatTime } from "@/lib/time";
import { formatMoney } from "@/lib/money";
import { WeekStrip } from "@/components/ui/WeekStrip";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useState, useTransition } from "react";
import { createBookingAttempt } from "@/lib/booking/actions";
import { useHydrated } from "@/components/auth/use-hydrated";

export type PickerData = { professional: PublicProfessional; slots: PublicSlot[]; settingsReady: boolean; week: number; now: string };
export function SlotPicker({ data }: { data: PickerData }) {
  const t = useTranslations("discovery");
  const locale = useLocale() as Locale;
  const search = useSearchParams();
  const router = useRouter();
  const [pending, transition] = useTransition();
  const ready = useHydrated();
  const [error, setError] = useState("");
  const r = useTranslations("reservation"), v = useTranslations("validation");
  const pathname = usePathname();
  const type = search.get("type") === "couple" ? "couple" : "individual";
  const selectedId = search.get("slot");
  const selected = data.slots.find((slot) => slot.id === selectedId);
  const day = search.get("day") ?? (selected ? cairoDay(selected.startsAt).key : data.slots[0] ? cairoDay(data.slots[0].startsAt).key : undefined);
  const price = type === "individual" ? data.professional.priceIndividualMinor : data.professional.priceCoupleMinor;
  function update(values: Record<string, string | null>) {
    const next = new URLSearchParams(search.toString());
    for (const [key, value] of Object.entries(values)) { if (value === null) next.delete(key); else next.set(key, value); }
    router.replace(`${pathname}?${next}`, { scroll: false });
  }
  return <div className="flex flex-col gap-6">
    <h1 className="text-page font-semibold text-deep">{t("chooseTime")}</h1>
    <p className="text-ink-2">{data.professional.name} · {t("online")} · {t("cairo")}</p>
    <div className="grid items-start gap-6 xl:grid-cols-3">
      <div className="flex min-w-0 flex-col gap-5 xl:col-span-2">
        <WeekStrip locale={locale} now={data.now} compact weekOffset={data.week} maxOffset={3}
          onWeekChange={(offset) => update({ week: String(offset), day: null, slot: null })}
          selected={day} onSelect={(key) => update({ day: key, slot: null })}
          dayInfo={(date) => { const count = data.slots.filter((slot) => cairoDay(slot.startsAt).key === date.key).length; return { state: count ? "open" : "full", slots: count }; }}
          labels={{ prev: t("prev"), next: t("next"), full: t("noTimes"), off: t("noTimes"), today: t("today"), slots: (count) => t("times", { count }), region: t("week") }} />
        <SegmentedControl label={t("sessionType")} value={type} options={[{ value: "individual", label: t("individual") }, { value: "couple", label: t("couple") }]} onChange={(value) => update({ type: value })} />
        {!data.settingsReady ? <p role="status">{t("settingsMissing")}</p> : null}
        {selectedId && !selected ? <p role="alert">{t("unavailable")}</p> : null}
        <div className="grid gap-3 md:grid-cols-2" role="group" aria-label={t("availableTimes")}>
          {data.slots.filter((slot) => cairoDay(slot.startsAt).key === day).map((slot) => <Button key={slot.id} variant={selected?.id === slot.id ? "primary" : "ghost"}
            aria-pressed={selected?.id === slot.id} onClick={() => update({ slot: slot.id, day: cairoDay(slot.startsAt).key })}>
            <bdi>{formatTime(slot.startsAt, locale)} · {t("duration", { count: slot.durationMinutes })}</bdi>
          </Button>)}
        </div>
        {!data.slots.some((slot) => cairoDay(slot.startsAt).key === day) ? <p role="status">{t("emptySlots")}</p> : null}
      </div>
      <Card><h2 className="mb-4 text-section font-semibold">{t("selection")}</h2>
        {selected ? <div className="flex flex-col gap-3" data-testid="selection" data-slot-id={selected.id} data-starts-at={selected.startsAt} data-price-minor={price}>
          <p>{data.professional.name}</p><p>{formatDate(selected.startsAt, locale)}</p><p><bdi>{formatTime(selected.startsAt, locale)}</bdi></p>
          <p>{t("duration", { count: selected.durationMinutes })}</p><p>{t(type)}</p>
          {price !== null ? <p>{formatMoney(price, locale, t("currency"))}</p> : null}
          <p>{t(selected.noticeClass === "short_notice" ? "shortNotice" : "standardNotice")}</p>
          <p className="text-ui text-ink-2">{t("selectionOnly")}</p>
          <Button disabled={pending || !ready} onClick={() => transition(async () => {
            try {
              const result = await createBookingAttempt({ slotId: selected.id, sessionType: type });
              if (result.ok) router.push(`/reserve?attempt=${result.attemptId}`);
              else setError(result.code);
            } catch { setError("booking.retryable"); }
          })}>{r(pending ? "pending" : "continue")}</Button>
          {error ? <p role="alert">{v(error as never)}</p> : null}
        </div> : <p>{t("noSelection")}</p>}
      </Card>
    </div>
  </div>;
}
