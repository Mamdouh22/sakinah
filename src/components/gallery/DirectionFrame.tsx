import type { ReactNode } from "react";

/** Renders its children in a forced direction, so both directions show on one page. */
export function DirectionFrame({ dir, children }: { dir: "ltr" | "rtl"; children: ReactNode }) {
  return (
    <div dir={dir} data-frame-dir={dir} className="min-w-0">
      {children}
    </div>
  );
}
