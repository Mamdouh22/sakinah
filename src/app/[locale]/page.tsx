import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LanguageSwitcher } from "@/components/shell/LanguageSwitcher";
import { routing } from "@/i18n/routing";

// Minimal production home page (FR-001): the product name, the language switcher and one line.
// It carries noindex through the locale layout until SITE_LAUNCHED is true. No link to the gallery.
export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("common");
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col items-center justify-center gap-6 px-6 text-center">
      <h1 className="text-display text-deep">{t("appName")}</h1>
      <p className="text-body text-ink-2">{t("homeLine")}</p>
      <LanguageSwitcher />
    </main>
  );
}
