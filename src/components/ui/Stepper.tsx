import { Icon } from "./Icon";

export type Step = { label: string; state: "done" | "current" | "upcoming" };

/**
 * "responsive" (the default) is vertical below 768 and horizontal from 768, as in production.
 * "vertical" and "horizontal" force one layout at any width, so the gallery can show both.
 * Mirrors with direction through flex order.
 */
export type StepperLayout = "responsive" | "vertical" | "horizontal";

const LIST: Record<StepperLayout, string> = {
  responsive: "flex-col gap-4 md:flex-row md:gap-0",
  vertical: "flex-col gap-4",
  horizontal: "flex-row gap-0",
};
const ITEM: Record<StepperLayout, string> = {
  responsive: "items-start md:flex-col",
  vertical: "items-start",
  horizontal: "flex-col items-start",
};
const HEAD: Record<StepperLayout, string> = {
  responsive: "md:w-full",
  vertical: "",
  horizontal: "w-full",
};
const LINE: Record<StepperLayout, string> = {
  responsive: "hidden md:block",
  vertical: "hidden",
  horizontal: "block",
};
const TEXT: Record<StepperLayout, string> = {
  responsive: "md:pe-3",
  vertical: "",
  horizontal: "pe-3",
};

export function Stepper({ steps, label, layout = "responsive" }: { steps: Step[]; label: string; layout?: StepperLayout }) {
  return (
    <ol aria-label={label} data-layout={layout} className={`m-0 flex list-none p-0 ${LIST[layout]}`}>
      {steps.map((s, i) => (
        <li
          key={s.label}
          aria-current={s.state === "current" ? "step" : undefined}
          data-state={s.state}
          className={`flex flex-1 gap-3 ${ITEM[layout]}`}
        >
          <div className={`flex items-center ${HEAD[layout]}`}>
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
              <span aria-hidden="true" className={`ms-2 h-0.5 flex-1 ${LINE[layout]} ${s.state === "done" ? "bg-primary" : "bg-line"}`} />
            ) : null}
          </div>
          <span className={`text-ui ${TEXT[layout]} ${s.state === "upcoming" ? "text-ink-3" : "font-medium text-ink"}`}>{s.label}</span>
        </li>
      ))}
    </ol>
  );
}
