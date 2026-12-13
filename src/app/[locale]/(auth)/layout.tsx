import type { ReactNode } from "react";
import { LanguageSwitcher } from "@/components/shell/LanguageSwitcher";
import { Logo } from "@/components/shell/Logo";
import { SkipLink } from "@/components/shell/SkipLink";

/**
 * Sign-in, sign-up and the link pages (G35): the logo, the language switcher, and one centred card.
 * The card has the same maximum width (from the theme) at every breakpoint, with gutters of 16, 24 and 48.
 * No shell, no sidebar, no bottom bar.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col" data-area="auth">
      <SkipLink />
      <header className="flex min-h-16 items-center justify-between gap-3 px-4 md:px-6 xl:px-12">
        <Logo />
        <LanguageSwitcher />
      </header>
      <main id="main" tabIndex={-1} className="flex min-w-0 flex-1 items-start justify-center px-4 pt-4 pb-10 outline-none md:px-6 xl:px-12">
        {/* A page that sets `data-wide` (the application form, G40) gets the wider card from the theme. */}
        <div className="w-full max-w-auth rounded-card border border-line bg-white p-5 md:p-6 has-[[data-wide]]:max-w-apply" data-auth-card>
          {children}
        </div>
      </main>
    </div>
  );
}
