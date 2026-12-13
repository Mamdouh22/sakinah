"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";
import { SPECIALTY_CODES } from "@/lib/onboarding/specialties";
import { SPECIALTIES_MAX } from "@/lib/validation";

type Props = {
  value: string[];
  onChange: (value: string[]) => void;
  /** Error text, already chosen by the form (it appears after a submit attempt). */
  error?: string;
  disabled?: boolean;
};

/**
 * G41: checkable chips from the fixed list of eight, in a group (a fieldset: its implicit role is "group") with a legend and a counter. No typing and no "add"
 * chip. Each chip is a 44px target built on the Checkbox pattern (a real checkbox, visually hidden), so keyboard and
 * screen readers work. A chosen chip shows a check mark and a fill: never colour alone.
 */
export function SpecialtyPicker({ value, onChange, error, disabled = false }: Props) {
  const t = useTranslations();
  const id = useId();
  const full = value.length >= SPECIALTIES_MAX;

  function toggle(code: string) {
    onChange(value.includes(code) ? value.filter((c) => c !== code) : [...value, code]);
  }

  return (
    <fieldset aria-describedby={`${id}-hint ${id}-count${error ? ` ${id}-error` : ""}`} className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0" data-testid="specialty-picker">
      <legend className="p-0 pb-1.5 text-ui font-medium text-ink">{t("apply.specialties.legend")}</legend>
      <p id={`${id}-hint`} className="m-0 text-caption text-ink-3">
        {t("apply.specialties.hint")}
      </p>
      <div className="flex flex-wrap gap-2">
        {SPECIALTY_CODES.map((code) => {
          const checked = value.includes(code);
          return (
            <label key={code} className="inline-flex">
              <input type="checkbox" name="specialties" value={code} checked={checked} disabled={disabled || (!checked && full)} onChange={() => toggle(code)} className="peer sr-only" />
              <span
                className={`inline-flex min-h-touch cursor-pointer items-center gap-1 rounded-pill border px-4 text-ui peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary peer-disabled:cursor-not-allowed peer-disabled:border-line peer-disabled:bg-sand peer-disabled:text-ink-3 ${
                  checked ? "border-primary bg-primary text-white" : "border-field bg-white text-ink"
                }`}
              >
                {checked ? <Icon name="check" /> : null}
                {t(`specialties.${code}`)}
              </span>
            </label>
          );
        })}
      </div>
      <p id={`${id}-count`} aria-live="polite" className="m-0 text-caption text-ink-3">
        {t("apply.specialties.counter", { count: value.length, max: SPECIALTIES_MAX })}
      </p>
      {error ? (
        <p id={`${id}-error`} className="m-0 text-caption text-clay-deep">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
