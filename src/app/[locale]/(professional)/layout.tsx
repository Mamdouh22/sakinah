import { ProfessionalShell } from "@/components/shell/ProfessionalShell";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <ProfessionalShell>{children}</ProfessionalShell>;
}
