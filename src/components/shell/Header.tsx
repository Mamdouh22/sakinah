import { HeaderMenu } from "./HeaderMenu";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { Logo } from "./Logo";
import { SignOutButton } from "./SignOutButton";

/**
 * Logo (below 1280; the sidebar carries it from 1280), then the language switcher from 768 up,
 * or a menu button holding the switcher below 768.
 */
export function Header() {
  return (
    <header className="flex min-h-16 items-center justify-between gap-3 border-b border-line bg-white px-4 md:px-6" data-shell="header">
      <div className="xl:invisible">
        <Logo />
      </div>
      <div className="hidden items-center gap-3 md:flex">
        <div data-shell="header-switcher">
          <LanguageSwitcher />
        </div>
        <SignOutButton />
      </div>
      <HeaderMenu />
    </header>
  );
}
