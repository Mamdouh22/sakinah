"use client";

import { useId, useRef, useState } from "react";
import { shortenFileName } from "@/lib/file-name";
import { Icon } from "./Icon";

type Props = {
  label: string;
  hint: string;
  chooseLabel: string;
  removeLabel: string;
  errorTooLarge: string;
  errorWrongType: string;
  accept?: string; // for example "image/png,image/jpeg"
  maxBytes?: number;
  error?: string;
  disabled?: boolean;
  initialFile?: { name: string; size: number };
  className?: string;
  onChange?: (file: File | null) => void;
};

function size(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function FileUpload({ label, hint, chooseLabel, removeLabel, errorTooLarge, errorWrongType, accept, maxBytes, error, disabled, initialFile, className = "", onChange }: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; size: number } | null>(initialFile ?? null);
  const [own, setOwn] = useState<string | undefined>();
  const shown = error ?? own;

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (accept && !accept.split(",").some((t) => (t.endsWith("/*") ? f.type.startsWith(t.slice(0, -1)) : f.type === t.trim()))) {
      setOwn(errorWrongType);
      return;
    }
    if (maxBytes && f.size > maxBytes) {
      setOwn(errorTooLarge);
      return;
    }
    setOwn(undefined);
    setFile({ name: f.name, size: f.size });
    onChange?.(f);
  };

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <span id={`${id}-label`} className="text-ui font-medium text-ink">{label}</span>
      <div
        className={`flex flex-col gap-3 rounded-input border border-dashed p-4 ${disabled ? "border-line bg-sand text-ink-3" : shown ? "border-clay-deep bg-white" : "border-field bg-white"}`}
      >
        {file ? (
          <div className="flex min-h-touch items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2">
              <Icon name="description" className="shrink-0 text-ink-3" />
              <span className="min-w-0 text-ui text-ink">
                <span className="sr-only">{file.name}</span>
                <span dir="ltr" aria-hidden="true" title={file.name} className="inline-block">{shortenFileName(file.name)}</span>
                <span className="ms-2 text-caption text-ink-3" dir="ltr">{size(file.size)}</span>
              </span>
            </span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                setFile(null);
                if (input.current) input.current.value = "";
                onChange?.(null);
              }}
              className="focus-ring inline-flex min-h-touch shrink-0 items-center gap-1 rounded-pill px-3 text-ui text-clay-deep"
            >
              <Icon name="close" />
              {removeLabel}
            </button>
          </div>
        ) : (
          <label
            className={`focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary inline-flex min-h-touch items-center justify-center gap-2 self-start rounded-pill border border-field bg-white px-5 text-ui font-medium text-deep ${disabled ? "cursor-not-allowed text-ink-3" : "cursor-pointer hover:bg-sand"}`}
          >
            <Icon name="upload" />
            {chooseLabel}
            <input
              ref={input}
              id={id}
              type="file"
              accept={accept}
              disabled={disabled}
              aria-labelledby={`${id}-label`}
              aria-describedby={`${id}-hint`}
              onChange={(e) => pick(e.target.files?.[0])}
              className="sr-only"
            />
          </label>
        )}
        <p id={`${id}-hint`} className="text-caption text-ink-3">{hint}</p>
      </div>
      {shown ? <p role="alert" className="text-caption text-clay-deep">{shown}</p> : null}
    </div>
  );
}
