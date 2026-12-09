import type { ReactNode } from "react";

/** Keeps times, codes, handles and emails left to right inside Arabic text. */
export function Ltr({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span dir="ltr" className={`inline-block ${className}`}>
      {children}
    </span>
  );
}
