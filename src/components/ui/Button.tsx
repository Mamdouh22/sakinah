"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { Icon } from "./Icon";

export type ButtonVariant = "primary" | "ghost" | "clayOutline" | "clayFilled";
export type ButtonSize = "lg" | "md"; // 52px and 44px. Nothing smaller is interactive.

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-primary text-white force-hover:bg-deep",
  ghost: "bg-white text-deep border border-field force-hover:bg-sand",
  clayOutline: "bg-white text-clay-deep border border-clay-deep force-hover:bg-bad-bg",
  clayFilled: "bg-clay-deep text-white force-hover:bg-clay-ink",
};
const DISABLED = "aria-disabled:bg-sand aria-disabled:text-ink-3 aria-disabled:border-line aria-disabled:cursor-not-allowed";
const SIZE: Record<ButtonSize, string> = { lg: "min-h-primary px-6", md: "min-h-touch px-5" };

type Props = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: string;
  loading?: boolean;
  disabled?: boolean;
  href?: string;
  forceState?: "hover" | "focus";
  children: ReactNode;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "disabled">;

export function Button({
  variant = "primary",
  size = "lg",
  icon,
  loading = false,
  disabled = false,
  href,
  forceState,
  children,
  className = "",
  type = "button",
  ...rest
}: Props) {
  const inactive = disabled || loading;
  const cls = `focus-ring relative inline-flex items-center justify-center gap-2 rounded-pill border-0 text-ui font-medium text-center no-underline transition-colors ${VARIANT[variant]} ${SIZE[size]} ${DISABLED} ${className}`;
  // While loading, the label stays in place (invisible, still read by assistive technology) so the width never changes,
  // and the spinner is centred over it.
  const content = (
    <>
      {loading ? (
        <span aria-hidden="true" className="absolute size-4 animate-spin rounded-full border-2 border-current border-e-transparent" />
      ) : null}
      <span className={`inline-flex items-center justify-center gap-2 ${loading ? "opacity-0" : ""}`}>
        {icon ? <Icon name={icon} /> : null}
        <span>{children}</span>
      </span>
    </>
  );
  if (href && !inactive) {
    return (
      <Link href={href} className={cls} data-force={forceState}>
        {content}
      </Link>
    );
  }
  return (
    <button
      type={type}
      className={cls}
      aria-disabled={inactive || undefined}
      disabled={loading || undefined}
      aria-busy={loading || undefined}
      data-force={forceState}
      {...rest}
      onClick={inactive ? (e) => e.preventDefault() : rest.onClick}
    >
      {content}
    </button>
  );
}
