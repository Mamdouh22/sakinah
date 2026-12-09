import { useTranslations } from "next-intl";
export function Sample() {
  const t = useTranslations("ui");
  return <p>{t("hello")}{t("missing.one")}</p>;
}
