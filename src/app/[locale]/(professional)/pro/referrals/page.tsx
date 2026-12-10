import { PlaceholderPage } from "@/components/shell/PlaceholderPage";
import { requireRole } from "@/lib/auth/guards";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  await requireRole(["professional"], "/pro/referrals");
  return <PlaceholderPage locale={locale} area="professional" id="referrals" />;
}
