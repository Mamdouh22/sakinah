"use client";

import { useState } from "react";

type Props = {
  label: string;
  onLabel: string;
  offLabel: string;
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  forceFocus?: boolean;
  className?: string;
};

/** 52 by 32 switch with visible on/off text, never colour alone. */
export function Toggle({ label, onLabel, offLabel, checked, onChange, disabled, forceFocus, className = "" }: Props) {
  const [inner, setInner] = useState(checked ?? false);
  const on = checked ?? inner;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      data-force={forceFocus ? "focus" : undefined}
      onClick={() => {
        setInner(!on);
        onChange?.(!on);
      }}
      className={`focus-ring flex min-h-touch items-center gap-3 rounded-pill text-start disabled:cursor-not-allowed disabled:text-ink-3 ${className}`}
    >
      <span
        aria-hidden="true"
        className={`flex h-8 w-13 shrink-0 items-center rounded-pill p-1 transition-colors ${on ? "bg-primary" : "bg-field"} ${disabled ? "opacity-50" : ""}`}
      >
        <span className={`size-6 rounded-pill bg-white transition-transform ${on ? "dir-ltr:translate-x-5 dir-rtl:-translate-x-5" : ""}`} />
      </span>
      <span className="text-body">{label}</span>
      <span className="text-ui font-medium text-ink-2">{on ? onLabel : offLabel}</span>
    </button>
  );
}
