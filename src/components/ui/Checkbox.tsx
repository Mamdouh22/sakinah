"use client";

import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { Icon } from "./Icon";

type Props = { label: ReactNode; error?: string; forceFocus?: boolean } & Omit<InputHTMLAttributes<HTMLInputElement>, "type">;

/** 24px mark inside a 44px hit area. */
export function Checkbox({ label, error, className = "", disabled, forceFocus, ...rest }: Props) {
  const errorId = `${useId()}-error`;
  return (
    <div className={className}>
      <label className={`flex min-h-touch items-center gap-3 ${disabled ? "cursor-not-allowed text-ink-3" : "cursor-pointer text-ink"}`}>
        <input type="checkbox" disabled={disabled} aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined} className="peer sr-only" {...rest} />
        <span
          aria-hidden="true"
          data-force={forceFocus ? "focus" : undefined}
          className={`flex size-6 shrink-0 items-center justify-center rounded-small border-2 bg-white text-white peer-checked:border-primary peer-checked:bg-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary data-[force=focus]:outline-2 data-[force=focus]:outline-offset-2 data-[force=focus]:outline-primary peer-disabled:border-line peer-disabled:bg-sand peer-[:checked]:*:opacity-100 ${error ? "border-clay-deep" : "border-field"}`}
        >
          <Icon name="check" className="text-card opacity-0" />
        </span>
        <span className="text-body break-words">{label}</span>
      </label>
      {error ? <p id={errorId} className="ms-9 text-caption text-clay-deep">{error}</p> : null}
    </div>
  );
}
