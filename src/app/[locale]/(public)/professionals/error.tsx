"use client";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";

export default function ErrorPage({ reset }: { reset: () => void }) {
  const t = useTranslations("discovery");
  return <div className="flex flex-col gap-4"><p role="alert">{t("error")}</p><Button onClick={reset}>{t("retry")}</Button></div>;
}
