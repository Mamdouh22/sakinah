import { PlaceholderPage } from "@/components/shell/PlaceholderPage";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <PlaceholderPage locale={locale} area="professional" id="referrals" />;
}
