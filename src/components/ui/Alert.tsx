"use client";

import { useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import { Button } from "./Button";
import { Link } from "@/i18n/navigation";

export type AlertTone = "success" | "info" | "warning" | "blocking";

const TONE: Record<AlertTone, { box: string; icon: string; name: string }> = {
  success: { box: "bg-ok-bg text-ok-fg", icon: "mark_email_read", name: "success" },
  info: { box: "bg-sand text-ink", icon: "info", name: "info" },
  warning: { box: "bg-review-bg text-review-fg", icon: "warning", name: "warning" },
  blocking: { box: "bg-bad-bg text-bad-fg", icon: "report", name: "blocking" },
};

export type AlertLink = { label: string; onClick?: () => void; href?: string };

type Props = {
  tone?: AlertTone;
  title: string;
  children?: ReactNode;
  /** Action button at the end edge; it wraps below the text on narrow screens. */
  action?: { label: string; onClick?: () => void; href?: string };
  /**
   * A row of text links under the message (G36). Each has a 44px target. The alert is announced politely.
   */
  links?: AlertLink[];
  /** Announce the alert politely (aria-live). Always on when `links` is given. */
  polite?: boolean;
  /** Shows a close button. A blocking alert is never dismissible. */
  dismissible?: boolean;
  dismissLabel?: string;
  className?: string;
};

export function Alert({ tone = "info", title, children, action, links, polite = false, dismissible = false, dismissLabel = "", className = "" }: Props) {
  const [gone, setGone] = useState(false);
  const canDismiss = dismissible && tone !== "blocking";
  if (gone) return null;
  const t = TONE[tone];
  return (
    <div
      role={tone === "warning" || tone === "blocking" ? "alert" : "status"}
      data-tone={t.name}
      data-dismissible={canDismiss}
      aria-live={polite || links?.length ? "polite" : undefined}
      className={`flex flex-wrap items-start gap-3 rounded-input p-4 ${t.box} ${className}`}
    >
      <Icon name={t.icon} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1 basis-48">
        <p className="m-0 text-ui font-semibold">{title}</p>
        {children ? <div className="mt-1 text-ui">{children}</div> : null}
        {links?.length ? (
          <ul className="m-0 mt-alert-actions-top flex list-none flex-wrap gap-x-alert-actions p-0" data-alert-links>
            {links.map((l) => {
              const cls = "focus-ring inline-flex min-h-touch items-center rounded-pill px-1 text-ui font-medium text-current underline";
              return (
                <li key={l.label}>
                  {l.href ? (
                    <Link href={l.href} className={cls}>
                      {l.label}
                    </Link>
                  ) : (
                    <button type="button" onClick={l.onClick} className={`${cls} border-0 bg-transparent`}>
                      {l.label}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        ) : null}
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
