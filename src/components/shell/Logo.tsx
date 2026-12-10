import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Icon } from "@/components/ui/Icon";

/** The product mark and name, linking to the home page. */
export async function Logo({ className = "" }: { className?: string }) {
  const t = await getTranslations("common");
  return (
    <Link href="/" data-shell="logo" className={`focus-ring inline-flex min-h-touch items-center gap-2 rounded-pill px-1 text-card font-semibold text-deep ${className}`}>
      <Icon name="spa" className="text-primary" />
      {t("appName")}
    </Link>
  );
}
