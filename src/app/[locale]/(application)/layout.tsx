import type { Metadata } from "next";
import type { ReactNode } from "react";
import { setRequestLocale } from "next-intl/server";
import { LanguageSwitcher } from "@/components/shell/LanguageSwitcher";
import { Logo } from "@/components/shell/Logo";
import { SignOutButton } from "@/components/shell/SignOutButton";
import { SkipLink } from "@/components/shell/SkipLink";
import { requireRole } from "@/lib/auth/guards";

// The application area is never indexed and is not linked from any public screen.
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Application area (slice 003, gap G44): the same minimal shell as the admin area. Logo, the person's name, the
 * language switcher and sign-out; no sidebar and no bottom bar. The layout checks the status too, but it is never the
 * only check: each page calls `requireRole` itself.
 */
export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const account = await requireRole(["applicant", "rejected"], "/application");
  return (
    <div className="flex min-h-dvh flex-col" data-area="application">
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
