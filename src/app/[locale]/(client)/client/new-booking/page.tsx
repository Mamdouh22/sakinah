import { PlaceholderPage } from "@/components/shell/PlaceholderPage";
import { requireRole } from "@/lib/auth/guards";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  await requireRole(["client"], "/client/new-booking");
  return <PlaceholderPage locale={locale} area="client" id="new-booking" />;
}
