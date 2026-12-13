import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

export type StatusPanelKind = "under_review" | "needs_info" | "rejected";

const ICON: Record<StatusPanelKind, string> = { under_review: "hourglass_top", needs_info: "edit_note", rejected: "block" };
const BADGE: Record<StatusPanelKind, string> = { under_review: "bg-sand text-primary", needs_info: "bg-review-bg text-review-fg", rejected: "bg-bad-bg text-bad-fg" };

type Props = {
  kind: StatusPanelKind;
  heading: string;
  /** The line under the heading. */
  body: string;
  /** Short facts: date received, answer time, the notified email. Gender-neutral. */
  lines?: string[];
  /** The admin's own words, shown as a quote under its label (the message or the reason). Shown exactly as written. */
  quote?: { label: string; text: string } | null;
  /** At most one primary action (G43). */
  action?: { label: string; href: string } | null;
  /** Anything that belongs under the panel, such as the document list. */
  children?: ReactNode;
};

/**
 * G43: one centred card at every width (the width of the sign-in card, G35) with a status icon, a heading, the lines, at
 * most one primary action, and the quoted block for the admin's text. Used for under review, needs more information and
 * rejected. It takes ready text, so the page names the professional by type and keeps the wording gender-neutral.
 */
export function StatusPanel({ kind, heading, body, lines = [], quote = null, action = null, children }: Props) {
  return (
    <section data-panel={kind} className="mx-auto flex w-full max-w-auth flex-col gap-5 rounded-card border border-line bg-white p-5 md:p-6">
      <div className="flex flex-col items-start gap-3">
        <span className={`inline-flex size-12 items-center justify-center rounded-pill ${BADGE[kind]}`}>
          <Icon name={ICON[kind]} className="text-section" />
        </span>
        <h1 className="m-0 text-page text-ink" data-testid="application-heading">
          {heading}
        </h1>
        <p className="m-0 text-body text-ink">{body}</p>
      </div>

      {lines.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-2 p-0 text-ui text-ink-2" data-testid="application-lines">
          {lines.map((line) => (
            <li key={line} className="flex items-start gap-2">
              <Icon name="check_circle" className="mt-0.5 shrink-0 text-sage" />
              <span className="min-w-0 break-words">{line}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {quote ? (
        <figure className="m-0 flex flex-col gap-1 rounded-input border-s-4 border-sage bg-sand p-4" data-testid="application-quote">
          <figcaption className="text-caption font-medium text-ink-2">{quote.label}</figcaption>
          {/* The admin's text can be in any language and any direction; it is shown as written. */}
          <blockquote dir="auto" className="m-0 whitespace-pre-line break-words text-body text-ink">
            {quote.text}
          </blockquote>
        </figure>
      ) : null}

      {children}

      {action ? (
        <div data-testid="application-action" className="flex">
          <Button href={action.href} className="w-full">
            {action.label}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
