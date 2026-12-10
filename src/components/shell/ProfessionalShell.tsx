import type { ReactNode } from "react";
import { PROFESSIONAL_NAV } from "@/config/navigation";
import { BottomBar } from "./BottomBar";
import { Header } from "./Header";
import { Sidebar } from "./Sidebar";
import { SkipLink } from "./SkipLink";

/** Professional area: 240px sidebar from 1280, bottom bar of four plus More below it. Main padding 32 and 36 at desktop. */
export function ProfessionalShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh" data-area="professional">
      <SkipLink />
      <Sidebar entries={PROFESSIONAL_NAV} width={240} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-4 pt-6 pb-28 outline-none md:px-6 xl:px-9 xl:py-8">
          {children}
        </main>
      </div>
      <BottomBar entries={PROFESSIONAL_NAV} />
    </div>
  );
}
