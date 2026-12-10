"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { isActive, type NavEntry } from "@/config/navigation";
import { Icon } from "@/components/ui/Icon";

/** One navigation entry as a sidebar row or a bottom bar tab. The active entry has aria-current="page". */
export function NavLink({ entry, variant, onNavigate }: { entry: NavEntry; variant: "sidebar" | "bar" | "sheet"; onNavigate?: () => void }) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const active = isActive(entry, pathname);
  const label = variant === "bar" && entry.barLabelKey ? t(entry.barLabelKey) : t(entry.labelKey);

  const base = "focus-ring flex items-center text-ui";
  const style =
    variant === "bar"
      ? `relative min-h-touch min-w-0 flex-1 flex-col justify-center gap-0.5 rounded-input px-1 text-caption ${active ? "border border-line bg-white font-semibold text-deep" : "text-ink-2"}`
      : `min-h-touch gap-3 rounded-pill px-4 ${active ? "border border-line bg-white font-semibold text-deep" : "border border-transparent text-ink-2 force-hover:bg-white"}`;

  return (
    <Link href={entry.href} aria-current={active ? "page" : undefined} onClick={onNavigate} className={`${base} ${style}`} data-nav={entry.id}>
      {variant === "bar" && active ? <span aria-hidden="true" className="absolute inset-x-4 top-0 h-0.5 rounded-pill bg-primary" /> : null}
      <Icon name={entry.icon} />
      <span data-label className={variant === "bar" ? "max-w-full truncate" : "min-w-0 break-words"}>{label}</span>
    </Link>
  );
}
