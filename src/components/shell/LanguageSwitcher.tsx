"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { buildLocaleCookie } from "@/i18n/locale-cookie";
import { isLocale } from "@/i18n/routing";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useSearchParams } from "next/navigation";

/**
 * Each language is named in its own language. The choice keeps the current path and is written to
 * the NEXT_LOCALE cookie on every switch, including back to Arabic, so "/" means "your last choice".
 */
export function LanguageSwitcher({ className = "" }: { className?: string }) {
  const t = useTranslations("common");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const search = useSearchParams();

  return (
    <SegmentedControl
      label={t("language")}
      value={locale}
      className={className}
      options={[
        { value: "ar", label: t("languageAr"), lang: "ar" },
        { value: "en", label: t("languageEn"), lang: "en" },
      ]}
      onChange={(next) => {
        if (!isLocale(next) || next === locale) return;
        document.cookie = buildLocaleCookie(next);
        const query = pathname.startsWith("/professionals/") || pathname === "/client/new-booking" || pathname === "/reserve" ? search.toString() : "";
        router.replace(query ? `${pathname}?${query}` : pathname, { locale: next });
      }}
    />
  );
}
