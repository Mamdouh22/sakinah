import type { ReactNode } from "react";

/** One component's section of the gallery. The id is the manifest key. */
export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section data-gallery-section={id} aria-labelledby={`g-${id}`} className="flex flex-col gap-4">
      <h2 id={`g-${id}`} className="text-section">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** A grid of labelled states. One column on mobile, two from 768, three from 1280. */
export function StateGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{children}</div>;
}

/** One state of one component, with its caption. The state key is "section:state". */
export function State({ id, caption, wide = false, children }: { id: string; caption: string; wide?: boolean; children: ReactNode }) {
  return (
    <div data-gallery-state={id} className={`flex min-w-0 flex-col gap-2 rounded-card border border-line bg-white p-4 ${wide ? "md:col-span-2 xl:col-span-3" : ""}`}>
      <p className="m-0 text-caption text-ink-3">{caption}</p>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
