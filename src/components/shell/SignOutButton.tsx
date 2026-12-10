"use client";

import { useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { signOut } from "@/lib/auth/actions";

/** Ends this session only, then the person is taken to sign-in (FR-017). Used in the client, professional and admin headers. */
export function SignOutButton({ className = "" }: { className?: string }) {
  const t = useTranslations("auth");
  const locale = useLocale();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="ghost"
      size="md"
      loading={pending}
      className={className}
      data-testid="sign-out"
      onClick={() => startTransition(async () => signOut(locale))}
    >
      {t("signOut")}
    </Button>
  );
}
