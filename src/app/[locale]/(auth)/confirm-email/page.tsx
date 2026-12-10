import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ConfirmEmailForm } from "@/components/auth/ConfirmEmailForm";
import { LinkInvalidPanel } from "@/components/auth/LinkInvalidPanel";
import { now } from "@/lib/auth/clock";
import { checkConfirmToken } from "@/lib/auth/confirm-email";
import { db } from "@/lib/db/client";

// A token page: never indexed, never sends the address on (G37, research R-05). Cache and referrer headers are in next.config.ts.
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

/**
 * Confirm email (G37). The token is only checked here, not used. The page is never redirected for a signed-in visitor
 * (FR-030a): it works for anyone and acts only on the account the link was issued for.
 */
export default async function Page({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ token?: string | string[] }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { token } = await searchParams;
  const value = typeof token === "string" ? token : "";
  const valid = value ? await checkConfirmToken(db(), value, now()) : false;
  const t = await getTranslations("auth");
  return (
    <div className="flex flex-col gap-5">
      <h1 className="m-0 text-page text-ink">{valid ? t("confirm.title") : t("linkInvalidPage.title")}</h1>
      {valid ? <ConfirmEmailForm token={value} /> : <LinkInvalidPanel />}
    </div>
  );
}
