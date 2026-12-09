import { Icon } from "./Icon";

export type Step = { label: string; state: "done" | "current" | "upcoming" };

/** Vertical on mobile, horizontal from 768. Mirrors with direction through flex order. */
export function Stepper({ steps, label }: { steps: Step[]; label: string }) {
  return (
    <ol aria-label={label} className="m-0 flex list-none flex-col gap-4 p-0 md:flex-row md:gap-0">
      {steps.map((s, i) => (
        <li
          key={s.label}
          aria-current={s.state === "current" ? "step" : undefined}
          data-state={s.state}
          className="flex flex-1 items-start gap-3 md:flex-col md:items-start"
        >
          <div className="flex items-center md:w-full">
            <span
              aria-hidden="true"
              className={`flex size-7 shrink-0 items-center justify-center rounded-pill text-caption font-semibold ${
                s.state === "done"
                  ? "bg-primary text-white"
                  : s.state === "current"
                    ? "border-2 border-primary bg-white text-primary ring-2 ring-mint"
                    : "border border-field bg-white text-ink-3"
              }`}
            >
              {s.state === "done" ? <Icon name="check" className="text-card" /> : i + 1}
            </span>
            {i < steps.length - 1 ? (
              <span aria-hidden="true" className={`ms-2 hidden h-0.5 flex-1 md:block ${s.state === "done" ? "bg-primary" : "bg-line"}`} />
            ) : null}
          </div>
          <span className={`text-ui md:pe-3 ${s.state === "upcoming" ? "text-ink-3" : "font-medium text-ink"}`}>{s.label}</span>
        </li>
      ))}
    </ol>
  );
}
