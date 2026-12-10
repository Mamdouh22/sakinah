import type { Metadata } from "next";
import type { ReactNode } from "react";
import { setRequestLocale } from "next-intl/server";
import { LanguageSwitcher } from "@/components/shell/LanguageSwitcher";
import { Logo } from "@/components/shell/Logo";
import { SignOutButton } from "@/components/shell/SignOutButton";
import { SkipLink } from "@/components/shell/SkipLink";
import { requireRole } from "@/lib/auth/guards";

// The team area is never indexed and is not linked from any public screen (G38).
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Admin area: a minimal shell, the person's name and a sign-out control in a header, no sidebar and no bottom bar
 * (G38). The layout checks the role too, but it is never the only check: the page calls `requireRole` itself.
 */
export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const account = await requireRole(["admin"], "/admin");
  return (
    <div className="flex min-h-dvh flex-col" data-area="admin">
      <SkipLink />
      <header className="flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-line bg-white px-4 md:px-6" data-shell="header">
        <Logo />
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-ui text-ink-2" dir="auto" data-testid="person-name">
            {account.fullName}
          </span>
          <LanguageSwitcher />
          <SignOutButton />
        </div>
      </header>
      <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-4 pt-6 pb-10 outline-none md:px-6 xl:px-11 xl:py-9">
        {children}
      </main>
    </div>
  );
}
