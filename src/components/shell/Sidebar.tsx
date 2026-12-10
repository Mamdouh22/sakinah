import { getTranslations } from "next-intl/server";
import type { NavEntry } from "@/config/navigation";
import { Logo } from "./Logo";
import { NavLink } from "./NavLink";

/**
 * From 1280 up. 260px wide for clients and 240px for professionals, at the inline start
 * (right in Arabic, left in English), on the sand tint. Active entry: white pill, 1px border, deep green.
 */
export async function Sidebar({ entries, width }: { entries: NavEntry[]; width: 260 | 240 }) {
  const t = await getTranslations("shell");
  return (
    <aside className={`hidden shrink-0 bg-sand xl:block ${width === 260 ? "w-65" : "w-60"}`} data-shell="sidebar">
      <nav aria-label={t("mainNav")} className="sticky top-0 flex max-h-dvh flex-col gap-1 overflow-y-auto p-4">
        <Logo className="mb-3" />
        {entries.map((e) => (
          <NavLink key={e.id} entry={e} variant="sidebar" />
        ))}
      </nav>
    </aside>
  );
}
