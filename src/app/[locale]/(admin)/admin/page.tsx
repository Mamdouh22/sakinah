import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireRole } from "@/lib/auth/guards";

/** The admin landing page: the area name and the signed-in person. The real content belongs to later slices (FR-033). */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const account = await requireRole(["admin"], "/admin");
  const areas = await getTranslations("areas");
  const shell = await getTranslations("shell");
  return (
    <div className="flex max-w-prose flex-col gap-2">
      <h1 className="text-display text-ink" data-testid="area-name">
        {areas("admin")}
      </h1>
      <p className="m-0 text-ui text-ink-2" dir="auto" data-testid="person-name">
        {account.fullName}
      </p>
      <p className="text-body text-ink-2">{shell("placeholder")}</p>
    </div>
  );
}
