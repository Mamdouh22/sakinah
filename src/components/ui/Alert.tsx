"use client";

import { useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import { Button } from "./Button";

export type AlertTone = "success" | "info" | "warning" | "blocking";

const TONE: Record<AlertTone, { box: string; icon: string; name: string }> = {
  success: { box: "bg-ok-bg text-ok-fg", icon: "mark_email_read", name: "success" },
  info: { box: "bg-sand text-ink", icon: "info", name: "info" },
  warning: { box: "bg-review-bg text-review-fg", icon: "warning", name: "warning" },
  blocking: { box: "bg-bad-bg text-bad-fg", icon: "report", name: "blocking" },
};

type Props = {
  tone?: AlertTone;
  title: string;
  children?: ReactNode;
  /** Action button at the end edge; it wraps below the text on narrow screens. */
  action?: { label: string; onClick?: () => void; href?: string };
  /** Shows a close button. A blocking alert is never dismissible. */
  dismissible?: boolean;
  dismissLabel?: string;
  className?: string;
};

export function Alert({ tone = "info", title, children, action, dismissible = false, dismissLabel = "", className = "" }: Props) {
  const [gone, setGone] = useState(false);
  const canDismiss = dismissible && tone !== "blocking";
  if (gone) return null;
  const t = TONE[tone];
  return (
    <div
      role={tone === "warning" || tone === "blocking" ? "alert" : "status"}
      data-tone={t.name}
      data-dismissible={canDismiss}
      className={`flex flex-wrap items-start gap-3 rounded-input p-4 ${t.box} ${className}`}
    >
      <Icon name={t.icon} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1 basis-48">
        <p className="m-0 text-ui font-semibold">{title}</p>
        {children ? <div className="mt-1 text-ui">{children}</div> : null}
      </div>
      {action ? (
        <Button variant="ghost" size="md" href={action.href} onClick={action.onClick} className="shrink-0">
          {action.label}
        </Button>
      ) : null}
      {canDismiss ? (
        <button
          type="button"
          aria-label={dismissLabel}
          onClick={() => setGone(true)}
          className="focus-ring inline-flex size-touch shrink-0 items-center justify-center rounded-pill"
        >
          <Icon name="close" />
        </button>
      ) : null}
    </div>
  );
}
