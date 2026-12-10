import type { ReactNode } from "react";
import { CLIENT_NAV } from "@/config/navigation";
import { BottomBar } from "./BottomBar";
import { Header } from "./Header";
import { Sidebar } from "./Sidebar";
import { SkipLink } from "./SkipLink";

/** Client area: 260px sidebar from 1280, bottom bar of five below it. Main padding 36 and 44 at desktop. */
export function ClientShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh" data-area="client">
      <SkipLink />
      <Sidebar entries={CLIENT_NAV} width={260} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-4 pt-6 pb-28 outline-none md:px-6 xl:px-11 xl:py-9">
          {children}
        </main>
      </div>
      <BottomBar entries={CLIENT_NAV} />
    </div>
  );
}
