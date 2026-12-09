"use client";

import type { InputHTMLAttributes } from "react";

type Props = { label: string; error?: boolean; forceFocus?: boolean } & Omit<InputHTMLAttributes<HTMLInputElement>, "type">;

/** A radio. Radios that share a `name` move with the arrow keys natively. */
export function Radio({ label, error, forceFocus, className = "", disabled, ...rest }: Props) {
  return (
    <label className={`flex min-h-touch items-center gap-3 ${disabled ? "cursor-not-allowed text-ink-3" : "cursor-pointer text-ink"} ${className}`}>
      <input type="radio" disabled={disabled} className="peer sr-only" {...rest} />
      <span
        aria-hidden="true"
        data-force={forceFocus ? "focus" : undefined}
        className={`flex size-6 shrink-0 items-center justify-center rounded-pill border-2 bg-white peer-checked:border-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary data-[force=focus]:outline-2 data-[force=focus]:outline-offset-2 data-[force=focus]:outline-primary peer-disabled:border-line peer-disabled:bg-sand peer-checked:*:scale-100 ${error ? "border-clay-deep" : "border-field"}`}
      >
        <span className="size-3 scale-0 rounded-pill bg-primary transition-transform" />
      </span>
      <span className="text-body break-words">{label}</span>
    </label>
  );
}

export function RadioGroup({ legend, children, error }: { legend: string; children: React.ReactNode; error?: string }) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col border-0 p-0">
      <legend className="mb-1 text-ui font-medium text-ink">{legend}</legend>
      {children}
      {error ? <p className="text-caption text-clay-deep">{error}</p> : null}
    </fieldset>
  );
}
