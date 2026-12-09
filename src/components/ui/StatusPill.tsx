import { Icon } from "./Icon";

export type PillStatus = "awaiting" | "review" | "confirmed" | "mismatch" | "expired" | "cancelled" | "completed";
export type PillTone = "neutral" | "ok" | "warn" | "bad";

export const STATUS_TONE: Record<PillStatus, PillTone> = {
  awaiting: "warn",
  review: "warn",
  confirmed: "ok",
  mismatch: "bad",
  expired: "neutral",
  cancelled: "neutral",
  completed: "neutral",
};

const STATUS_ICON: Record<PillStatus, string> = {
  awaiting: "schedule",
  review: "hourglass_top",
  confirmed: "check_circle",
  mismatch: "error",
  expired: "timer_off",
  cancelled: "cancel",
  completed: "task_alt",
};

const TONE: Record<PillTone, string> = {
  neutral: "bg-idle-bg text-idle-fg",
  ok: "bg-ok-bg text-ok-fg",
  warn: "bg-review-bg text-review-fg",
  bad: "bg-bad-bg text-bad-fg",
};

type Props = {
  /** Visible text. Colour never carries the meaning alone. */
  label: string;
  status?: PillStatus;
  tone?: PillTone;
  /** 26px list pill or 34px page pill with icon. */
  size?: 26 | 34;
  className?: string;
};

/** Text, tone and (page size) icon. Status pills are not interactive, so no touch target applies. */
export function StatusPill({ label, status, tone, size = 26, className = "" }: Props) {
  const resolved = tone ?? (status ? STATUS_TONE[status] : "neutral");
  return (
    <span
      data-status={status}
      data-tone={resolved}
      className={`inline-flex max-w-full items-center gap-1.5 rounded-pill text-caption font-medium ${size === 34 ? "min-h-8.5 px-4 text-ui" : "min-h-6.5 px-3"} ${TONE[resolved]} ${className}`}
    >
      {size === 34 && status ? <Icon name={STATUS_ICON[status]} className="text-card" /> : null}
      <span className="break-words">{label}</span>
    </span>
  );
}
