import { LanguageSwitcher } from "@/components/shell/LanguageSwitcher";
import { Logo } from "@/components/shell/Logo";
import { SkipLink } from "@/components/shell/SkipLink";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><SkipLink /><header className="flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-line bg-white px-4 py-3 md:px-6"><Logo /><LanguageSwitcher /></header>
    <main id="main" tabIndex={-1} className="mx-auto w-full max-w-7xl px-4 py-8 outline-none md:px-6">{children}</main></>;
}
