import { getTranslations, setRequestLocale } from "next-intl/server";
import { CLIENT_NAV, PROFESSIONAL_NAV, type NavArea } from "@/config/navigation";

/** A shell page with a heading and a one-line placeholder. No feature sits behind it (FR-024). */
export async function PlaceholderPage({ locale, area, id }: { locale: string; area: NavArea; id: string }) {
  setRequestLocale(locale);
  const entry = (area === "client" ? CLIENT_NAV : PROFESSIONAL_NAV).find((e) => e.id === id);
  if (!entry) throw new Error(`Unknown ${area} navigation entry: ${id}`);
  const nav = await getTranslations("nav");
  const shell = await getTranslations("shell");
  return (
    <div className="flex max-w-prose flex-col gap-2">
      <h1 className="text-display text-ink">{nav(entry.labelKey)}</h1>
      <p className="text-body text-ink-2">{shell("placeholder")}</p>
    </div>
  );
}
