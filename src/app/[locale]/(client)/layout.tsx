import { ClientShell } from "@/components/shell/ClientShell";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <ClientShell>{children}</ClientShell>;
}
