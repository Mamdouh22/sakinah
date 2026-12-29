"use client";

import { useState } from "react";
import type { Locale } from "@/i18n/routing";
import { Field } from "@/components/ui/Field";
import { formatMoneyCompact, poundsToPiastres, type Piastres } from "@/lib/money";
import { toWesternDigits } from "@/lib/validation/normalise-phone";

/**
 * The price entry field: the only place the compact «ج.م» is written (design system, spec FR-016).
 * While typing it shows the plain number; when left it shows the amount through formatMoneyCompact.
 * The value is held as whole piastres, never as a float.
 */
export function PriceField({ locale, label, hint, error: errorText, initial, currencyLabel }: { locale: Locale; label: string; hint: string; error: string; initial: Piastres; currencyLabel: string }) {
  const [piastres, setPiastres] = useState<Piastres | null>(initial);
  const [text, setText] = useState(String(initial / 100));
  const [editing, setEditing] = useState(false);

  const commit = () => {
    setEditing(false);
    try {
      setPiastres(poundsToPiastres(toWesternDigits(text).replace(/[,\s]/g, "")));
    } catch {
      setPiastres(null);
    }
  };

  return (
    <Field
      label={label}
      hint={hint}
      inputMode="decimal"
      value={editing || piastres === null ? text : formatMoneyCompact(piastres, locale, currencyLabel)}
      onFocus={() => setEditing(true)}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      error={!editing && piastres === null ? errorText : undefined}
      data-piastres={piastres ?? undefined}
    />
  );
}
