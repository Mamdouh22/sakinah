import { PlaceholderPage } from "@/components/shell/PlaceholderPage";
import { requireRole } from "@/lib/auth/guards";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const account = await requireRole(["client"], "/client/next-session");
  return <PlaceholderPage locale={locale} area="client" id="next-session" person={account.fullName} />;
}
