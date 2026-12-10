"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { SignOutButton } from "./SignOutButton";

/** Below 768 the header's controls collapse into this menu: a button that opens a sheet from the top. */
export function HeaderMenu() {
  const t = useTranslations("shell");
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="focus-ring inline-flex min-h-touch min-w-touch items-center justify-center gap-2 rounded-pill border border-field bg-white px-3 text-ui text-deep md:hidden"
        data-shell="menu-button"
      >
        <Icon name="menu" />
        <span>{t("menu")}</span>
      </button>
      <Dialog edge="top" open={open} onClose={() => setOpen(false)} title={t("menu")} actions={<Button variant="ghost" size="md" onClick={() => setOpen(false)}>{t("close")}</Button>}>
        <div className="flex flex-col gap-4">
          <LanguageSwitcher />
          <SignOutButton className="w-full" />
        </div>
      </Dialog>
    </>
  );
}
