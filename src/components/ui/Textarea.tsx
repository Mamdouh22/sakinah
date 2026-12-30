"use client";

import { useId, useState, type TextareaHTMLAttributes } from "react";

type Props = {
  label: string;
  max: number;
  /** Renders the counter text, for example "12 / 500". */
  counterText: (count: number, max: number) => string;
  hint?: string;
  error?: string;
} & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "maxLength" | "id">;

export function Textarea({ label, max, counterText, hint, error, className = "", onChange, defaultValue, disabled, ...rest }: Props) {
  const id = useId();
  const [count, setCount] = useState(String(defaultValue ?? "").length);
  const near = count >= max - 20;
  const atLimit = count >= max;
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-ui font-medium text-ink">{label}</label>
      <textarea
        id={id}
        maxLength={max}
        defaultValue={defaultValue}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-count${hint ? ` ${id}-hint` : ""}${error ? ` ${id}-error` : ""}`}
        onChange={(e) => {
          setCount(e.target.value.length);
          onChange?.(e);
        }}
        className={`min-h-32 w-full resize-y rounded-input border bg-white p-4 text-body text-ink outline-none focus:border-2 focus:border-primary disabled:cursor-not-allowed disabled:border-line disabled:bg-sand disabled:text-ink-3 ${error ? "border-clay-deep" : "border-field"}`}
        {...rest}
      />
      <div className="flex items-start justify-between gap-3">
        {hint ? <p id={`${id}-hint`} className="text-caption text-ink-3">{hint}</p> : <span />}
        <p
          id={`${id}-count`}
          aria-live={near ? "polite" : "off"}
          dir="ltr"
          className={`tabular shrink-0 text-caption ${atLimit ? "text-clay-deep" : "text-ink-3"}`}
        >
          {counterText(count, max)}
        </p>
      </div>
      {error ? <p id={`${id}-error`} className="text-caption text-clay-deep">{error}</p> : null}
    </div>
  );
}
