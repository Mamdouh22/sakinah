"use client";

import { useTranslations } from "next-intl";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import type { NavEntry } from "@/config/navigation";
import { NavLink } from "./NavLink";

/** The five professional entries that do not fit on the bar. Closes on selection, Escape and the overlay. */
export function MoreSheet({ open, onClose, entries }: { open: boolean; onClose: () => void; entries: NavEntry[] }) {
  const t = useTranslations("shell");
  return (
    <Dialog open={open} onClose={onClose} title={t("more")} actions={<Button variant="ghost" size="md" onClick={onClose}>{t("close")}</Button>}>
      <nav aria-label={t("moreNav")} className="flex flex-col gap-1">
        {entries.map((e) => (
          <NavLink key={e.id} entry={e} variant="sheet" onNavigate={onClose} />
        ))}
      </nav>
    </Dialog>
  );
}
