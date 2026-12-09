"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Destructive action sits at the start side; cancel and save at the end side. */
  destructive?: ReactNode;
  actions?: ReactNode;
  className?: string;
};

/**
 * Modal dialog on the native dialog element (focus trap, Escape, inert page behind).
 * Below 768px it is a bottom sheet.
 */
export function Dialog({ open, onClose, title, children, destructive, actions, className = "" }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={`m-0 mt-auto w-full max-w-none rounded-t-dialog border-0 bg-white p-0 text-ink shadow-dialog backdrop:bg-overlay md:m-auto md:w-full md:max-w-lg md:rounded-dialog ${className}`}
    >
      <div className="flex max-h-[90dvh] flex-col overflow-y-auto p-6">
        <span aria-hidden="true" className="mx-auto mb-4 h-1 w-10 rounded-pill bg-field md:hidden" />
        <h2 id={titleId} className="mb-3 text-section">{title}</h2>
        <div className="text-body text-ink-2">{children}</div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div>{destructive}</div>
          <div className="flex flex-wrap items-center gap-3">{actions}</div>
        </div>
      </div>
    </dialog>
  );
}
