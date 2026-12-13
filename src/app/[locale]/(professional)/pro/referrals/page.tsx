import { PlaceholderPage } from "@/components/shell/PlaceholderPage";
import { requireProfessionalArea } from "@/lib/auth/guards";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  await requireProfessionalArea("/pro/referrals");
  return <PlaceholderPage locale={locale} area="professional" id="referrals" />;
}
