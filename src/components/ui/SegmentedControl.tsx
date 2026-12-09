"use client";

import { useId, useRef, useState } from "react";

export type Segment = { value: string; label: string; lang?: string };

type Props = {
  label: string;
  options: Segment[];
  value?: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
  className?: string;
};

/** Two or three exclusive choices. Arrow keys move the selection, aware of text direction. */
export function SegmentedControl({ label, options, value, onChange, disabled, className = "" }: Props) {
  const id = useId();
  const [inner, setInner] = useState(value ?? options[0]?.value);
  const current = value ?? inner;
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const select = (i: number) => {
    const o = options[i];
    if (!o || disabled) return;
    setInner(o.value);
    onChange?.(o.value);
    refs.current[i]?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent, i: number) => {
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const forward = rtl ? "ArrowLeft" : "ArrowRight";
    const backward = rtl ? "ArrowRight" : "ArrowLeft";
    if (e.key === forward || e.key === "ArrowDown") {
      e.preventDefault();
      select((i + 1) % options.length);
    } else if (e.key === backward || e.key === "ArrowUp") {
      e.preventDefault();
      select((i - 1 + options.length) % options.length);
    }
  };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      id={id}
      className={`inline-flex min-h-touch items-stretch gap-1 rounded-pill bg-sand p-1 ${className}`}
    >
      {options.map((o, i) => {
        const on = o.value === current;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            lang={o.lang}
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            disabled={disabled}
            onClick={() => select(i)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={`focus-ring min-h-touch min-w-touch rounded-pill px-4 text-ui font-medium transition-colors disabled:cursor-not-allowed disabled:text-ink-3 ${on ? "border border-line bg-white text-deep" : "border border-transparent text-ink-2 force-hover:text-ink"}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
