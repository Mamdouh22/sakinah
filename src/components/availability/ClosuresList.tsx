"use client";

import { useId, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import type { Locale } from "@/i18n/routing";
import { removeClosure } from "@/lib/availability/actions";
import type { OwnClosureView } from "@/lib/availability/closure-actions";
import { cairoDay, dayNoon, formatDate, formatTimeRange } from "@/lib/time";
import { ClosureRefusalMessage } from "./ClosureRefusal";
import type { ClosureRefusal } from "./closures-model";

type Props = {
  closures: OwnClosureView[];
  /** Called once the server has removed it (or says it is already gone). The board moves focus. */
  onRemoved: (id: string) => void;
};

/**
 * The upcoming days off and blocks (FR-010), each with a Remove button that is never refused for protection (SC-006). The
 * private reason is shown here because this list is only ever drawn on the owner's own page (FR-016). Each Remove button is
 * named by the row it belongs to ("Remove" plus the day), so a screen-reader list of buttons is not eight identical words.
 */
export function ClosuresList({ closures, onRemoved }: Props) {
  const t = useTranslations("closures");
  const locale = useLocale() as Locale;
  const base = useId();
  const [refusal, setRefusal] = useState<ClosureRefusal | null>(null);
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);

  const remove = (id: string) => {
    if (pending) return;
    setRefusal(null);
    setBusy(id);
    startTransition(async () => {
      const result = await removeClosure({ closureId: id });
      if (result.ok) onRemoved(id);
      else {
        setRefusal(result);
        // Not found means it is already gone (removed in another tab): drop the row so the list matches the server.
        if (result.code === "closure.notFound") onRemoved(id);
      }
      setBusy(null);
    });
  };

  return (
    <section aria-labelledby="upcoming-heading" className="flex flex-col gap-3 rounded-card border border-line bg-white p-5">
      <h2 id="upcoming-heading" tabIndex={-1} className="text-card font-semibold text-ink outline-none">
        {t("upcoming_heading")}
      </h2>
      <div aria-live="assertive">{refusal ? <ClosureRefusalMessage refusal={refusal} /> : null}</div>
      {closures.length === 0 ? (
        <p data-testid="closures-empty" className="m-0 rounded-input bg-sand p-4 text-ui text-ink-2">
          {t("no_upcoming_empty_state")}
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {closures.map((c) => {
            const titleId = `${base}-t-${c.id}`;
            const buttonId = `${base}-b-${c.id}`;
            return (
              <li key={c.id} data-closure-id={c.id} className="flex items-center gap-3 rounded-input bg-sand px-4 py-3">
                <Icon name={c.wholeDay ? "event_busy" : "block"} className="shrink-0 text-ink-3" />
                <div className="flex min-w-0 flex-1 flex-col">
                  <strong id={titleId} className="text-ui font-semibold text-ink">
                    {formatDate(dayNoon(cairoDay(`${c.cairoDate}T12:00:00Z`)), locale)}
                  </strong>
                  <span className="text-caption text-ink-2 [overflow-wrap:anywhere]">
                    {c.wholeDay || !c.startsAt || !c.endsAt ? t("type_whole_day_tab") : <span dir="ltr">{formatTimeRange(c.startsAt, c.endsAt, locale)}</span>}
                    {c.reason ? ` · ${c.reason}` : ""}
                  </span>
                </div>
                <Button id={buttonId} aria-labelledby={`${buttonId} ${titleId}`} data-remove-id={c.id} variant="ghost" size="md" disabled={busy === c.id} onClick={() => remove(c.id)}>
                  {t("remove_action")}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="m-0 text-caption text-ink-2">{t("removal_note")}</p>
    </section>
  );
}
