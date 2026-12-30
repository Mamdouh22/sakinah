"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Icon } from "./Icon";

export type DropdownOption = { value: string; label: ReactNode; text: string };

type Props = {
  label: string;
  options: DropdownOption[];
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  emptyLabel?: string;
  error?: string;
  disabled?: boolean;
  forceOpen?: boolean;
  className?: string;
};

/** Custom listbox. The browser's native select is never used. */
export function Dropdown({ label, options, value, onChange, placeholder = "", emptyLabel = "", error, disabled, forceOpen, className = "" }: Props) {
  const id = useId();
  const [open, setOpen] = useState(Boolean(forceOpen));
  const [active, setActive] = useState(0);
  const [localValue, setCurrent] = useState(value ?? "");
  const current = value ?? localValue;
  const typed = useRef({ text: "", at: 0 });
  const root = useRef<HTMLDivElement>(null);
  const selected = options.find((o) => o.value === current);

  useEffect(() => {
    if (!open || forceOpen) return;
    const away = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open, forceOpen]);

  // Focus stays on the button, so the browser never scrolls to the highlighted option: do it, in the list and in any sheet around it.
  useEffect(() => {
    if (open && !forceOpen) document.getElementById(`${id}-opt-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, id, forceOpen]);

  const choose = (index: number) => {
    const option = options[index];
    if (!option) return;
    setCurrent(option.value);
    onChange?.(option.value);
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    const last = options.length - 1;
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        if (!open) setOpen(true);
        else setActive((i) => Math.min(i + 1, last));
        break;
      case "ArrowUp":
        e.preventDefault();
        if (!open) setOpen(true);
        else setActive((i) => Math.max(i - 1, 0));
        break;
      case "Home":
        if (open) { e.preventDefault(); setActive(0); }
        break;
      case "End":
        if (open) { e.preventDefault(); setActive(last); }
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        if (open) choose(active);
        else setOpen(true);
        break;
      case "Escape":
        if (open) { e.preventDefault(); setOpen(false); }
        break;
      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
          const now = Date.now();
          typed.current.text = now - typed.current.at > 600 ? e.key : typed.current.text + e.key;
          typed.current.at = now;
          const hit = options.findIndex((o) => o.text.toLowerCase().startsWith(typed.current.text.toLowerCase()));
          if (hit >= 0) { setActive(hit); if (!open) setOpen(true); }
        }
    }
  };

  const listId = `${id}-list`;
  return (
    <div ref={root} className={`relative flex flex-col gap-1.5 ${className}`}>
      <span id={`${id}-label`} className="text-ui font-medium text-ink">{label}</span>
      <button
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-labelledby={`${id}-label ${id}-value`}
        aria-activedescendant={open && options[active] ? `${id}-opt-${active}` : undefined}
        aria-invalid={error ? true : undefined}
        disabled={disabled}
        onClick={() => !disabled && setOpen((o) => !o)}
        onKeyDown={onKeyDown}
        className={`focus-ring flex min-h-primary w-full items-center justify-between gap-2 rounded-input border bg-white px-4 text-start text-body transition-colors hover:border-primary disabled:cursor-not-allowed disabled:border-line disabled:bg-sand disabled:text-ink-3 ${open ? "border-primary ring-2 ring-primary" : error ? "border-clay-deep" : "border-field"}`}
      >
        <span id={`${id}-value`} className={`min-w-0 flex-1 break-words ${selected ? "text-ink" : "text-ink-3"}`}>
          {selected ? selected.label : placeholder}
        </span>
        <Icon name="expand_more" className="shrink-0 text-ink-3" />
      </button>
      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-labelledby={`${id}-label`}
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-48 overflow-y-auto rounded-input border border-line bg-white p-1 shadow-float"
        >
          {options.length === 0 ? (
            <li role="option" aria-disabled="true" aria-selected="false" className="flex min-h-touch items-center px-3 text-ui text-ink-3">{emptyLabel}</li>
          ) : (
            options.map((o, i) => (
              <li
                key={o.value}
                id={`${id}-opt-${i}`}
                role="option"
                aria-selected={o.value === current}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(i)}
                className={`flex min-h-touch cursor-pointer items-center rounded-small px-3 text-ui break-words ${o.value === current ? "bg-primary text-white" : i === active ? "bg-sand text-ink" : "text-ink"}`}
              >
                {o.label}
              </li>
            ))
          )}
        </ul>
      ) : null}
      {error ? <p className="text-caption text-clay-deep">{error}</p> : null}
    </div>
  );
}
