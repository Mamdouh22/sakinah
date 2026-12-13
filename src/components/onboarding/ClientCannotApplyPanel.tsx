"use client";

import { useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { signOut } from "@/lib/auth/actions";

/**
 * G45: the existing info Alert with two text links. A signed-in client cannot apply, and no conversion is offered (FR-007).
 * "Sign out" ends this session only; "Back to your account" goes to the client's own landing page.
 */
export function ClientCannotApplyPanel({ backHref }: { backHref: string }) {
  const t = useTranslations("apply.cannotApply");
  const locale = useLocale();
  const [, startTransition] = useTransition();
  return (
    <Alert
      tone="info"
      title={t("title")}
      links={[
        { label: t("signOut"), onClick: () => startTransition(async () => signOut(locale)) },
        { label: t("back"), href: backHref },
      ]}
    >
      {t("body")}
    </Alert>
  );
}
