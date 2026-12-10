import { getTranslations } from "next-intl/server";

/** First thing in the tab order: jumps past the navigation to the page content. Visible only while focused. */
export async function SkipLink() {
  const t = await getTranslations("shell");
  return (
    <a
      href="#main"
      data-shell="skip"
      className="focus-ring sr-only rounded-pill bg-white px-4 py-2 text-ui focus:not-sr-only focus:fixed focus:start-4 focus:top-2 focus:z-20"
    >
      {t("skip")}
    </a>
  );
}
