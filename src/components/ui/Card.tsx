import type { ReactNode } from "react";

export type CardTone = "white" | "info" | "hero";

const TONE: Record<CardTone, string> = {
  white: "rounded-card border border-line bg-white p-6 text-ink",
  info: "rounded-input bg-sand p-4 text-ink",
  hero: "rounded-card bg-deep p-6 text-white",
};

export function Card({ tone = "white", title, children, className = "" }: { tone?: CardTone; title?: string; children: ReactNode; className?: string }) {
  return (
    <section data-tone={tone} className={`${TONE[tone]} ${className}`}>
      {title ? <h3 className="mb-2 text-card">{title}</h3> : null}
      <div className="text-body">{children}</div>
    </section>
  );
}
