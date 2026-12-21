import { getTranslations, setRequestLocale } from "next-intl/server";
import { VerificationBadge } from "@/components/onboarding/VerificationBadge";
import { CLIENT_NAV, PROFESSIONAL_NAV, type NavArea } from "@/config/navigation";

/**
 * A shell page with a heading and a one-line placeholder. No feature sits behind it (FR-024). The landing pages also
 * show the area name and the signed-in person (FR-033, G38).
 */
export async function PlaceholderPage({ locale, area, id, person, verified = false }: { locale: string; area: NavArea; id: string; person?: string; verified?: boolean }) {
  setRequestLocale(locale);
  const entry = (area === "client" ? CLIENT_NAV : PROFESSIONAL_NAV).find((e) => e.id === id);
  if (!entry) throw new Error(`Unknown ${area} navigation entry: ${id}`);
  const nav = await getTranslations("nav");
  const shell = await getTranslations("shell");
  const areas = await getTranslations("areas");
  return (
    <div className="flex max-w-prose flex-col gap-2">
      <h1 className="text-display text-ink">{nav(entry.labelKey)}</h1>
      {person ? (
        <div className="flex flex-wrap gap-x-2 text-ui text-ink-2" data-testid="who">
          <span data-testid="area-name">{areas(area === "client" ? "client" : "pro")}</span>
          <span aria-hidden="true">·</span>
          <span data-testid="person-name" dir="auto">{person}</span>
          <VerificationBadge verified={verified} />
        </div>
      ) : null}
      <p className="text-body text-ink-2">{shell("placeholder")}</p>
    </div>
  );
}
