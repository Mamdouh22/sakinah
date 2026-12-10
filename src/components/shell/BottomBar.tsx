"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { usePathname } from "@/i18n/navigation";
import { isMoreActive, type NavEntry } from "@/config/navigation";
import { Icon } from "@/components/ui/Icon";
import { MoreSheet } from "./MoreSheet";
import { NavLink } from "./NavLink";

/**
 * Below 1280, down to 360. 64px plus the safe-area inset, 44px targets. Clients see all five entries;
 * professionals see calendar, bookings, clients and More, with the other five in the More sheet.
 */
export function BottomBar({ entries }: { entries: NavEntry[] }) {
  const t = useTranslations("shell");
  const pathname = usePathname();
  const [more, setMore] = useState(false);
  const onBar = entries.filter((e) => e.placement === "bar");
  const inMore = entries.filter((e) => e.placement === "more");
  const moreActive = isMoreActive(entries, pathname);

  return (
    <>
    <nav
      aria-label={t("mainNav")}
      data-shell="bottom-bar"
      className="fixed inset-x-0 bottom-0 z-10 flex h-16 items-center gap-1 border-t border-line bg-sand px-2 pb-[env(safe-area-inset-bottom)] box-content xl:hidden"
    >
      {onBar.map((e) => (
        <NavLink key={e.id} entry={e} variant="bar" />
      ))}
      {inMore.length > 0 ? (
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={more}
            aria-current={moreActive ? "true" : undefined}
            data-nav="more"
            onClick={() => setMore(true)}
            className={`focus-ring relative flex min-h-touch min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-input px-1 text-caption ${moreActive ? "border border-line bg-white font-semibold text-deep" : "text-ink-2"}`}
          >
            {moreActive ? <span aria-hidden="true" className="absolute inset-x-4 top-0 h-0.5 rounded-pill bg-primary" /> : null}
            <Icon name="more_horiz" />
            <span className="max-w-full truncate">{t("more")}</span>
          </button>
      ) : null}
    </nav>
      {inMore.length > 0 ? <MoreSheet open={more} onClose={() => setMore(false)} entries={inMore} /> : null}
    </>
  );
}
