"use client";

import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";

type Props = {
  label: string;
  hint?: string;
  /** Error text. It appears after the field is left, or when `showError` is set (submit). */
  error?: string;
  showError?: boolean;
  required?: boolean;
  requiredMark?: string;
  forceState?: "focus";
  /** Extra classes for the input itself (for example the alignment of a left-to-right value). */
  inputClassName?: string;
  /** A control placed inside the field at the end edge (for example the show-password button). */
  endAdornment?: ReactNode;
  /** The hint is replaced by the error text while an error is shown (used by the password rule hint, G33). */
  replaceHintOnError?: boolean;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "id">;

export function Field({ label, hint, error, showError = false, required, requiredMark = "*", forceState, inputClassName = "", endAdornment, replaceHintOnError = false, className = "", onBlur, disabled, ...rest }: Props) {
  const id = useId();
  const [touched, setTouched] = useState(false);
  const visibleError = error && (touched || showError) ? error : undefined;
  const showHint = Boolean(hint) && !(replaceHintOnError && visibleError);
  const hintId = showHint ? `${id}-hint` : undefined;
  const errorId = visibleError ? `${id}-error` : undefined;
  const input = (
    <input
      id={id}
      required={required}
      disabled={disabled}
      aria-invalid={visibleError ? true : undefined}
      aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
      data-force={forceState}
      onBlur={(e) => {
        setTouched(true);
        onBlur?.(e);
      }}
      className={`${endAdornment ? "pe-14 " : ""}${inputClassName} min-h-primary w-full rounded-input border bg-white px-4 text-body text-ink outline-none transition-colors placeholder:text-ink-3 focus:border-2 focus:border-primary data-[force=focus]:border-2 data-[force=focus]:border-primary disabled:cursor-not-allowed disabled:border-line disabled:bg-sand disabled:text-ink-3 ${visibleError ? "border-clay-deep" : "border-field"}`}
      {...rest}
    />
  );
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-ui font-medium text-ink">
        {label}
        {required ? <span aria-hidden="true" className="ms-1 text-clay-deep">{requiredMark}</span> : null}
      </label>
      {endAdornment ? (
        <div className="relative">
          {input}
          <div className="absolute inset-y-0 end-0 flex items-center">{endAdornment}</div>
        </div>
      ) : (
        input
      )}
      {showHint ? (
        <p id={hintId} className="text-caption text-ink-3">
          {hint}
        </p>
      ) : null}
      {visibleError ? (
        <p id={errorId} className="text-caption text-clay-deep">
          {visibleError}
        </p>
      ) : null}
    </div>
  );
}
