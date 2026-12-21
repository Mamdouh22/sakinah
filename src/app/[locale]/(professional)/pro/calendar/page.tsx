import { PlaceholderPage } from "@/components/shell/PlaceholderPage";
import { requireProfessionalArea } from "@/lib/auth/guards";
import { db } from "@/lib/db/client";
import { readVerificationBadge } from "@/lib/onboarding/applications-repo";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const account = await requireProfessionalArea("/pro/calendar");
  // The badge is worked out from current rows on every request (FR-022a): a suspension or revocation removes it at once.
  const verified = await readVerificationBadge(db(), account.id);
  return <PlaceholderPage locale={locale} area="professional" id="calendar" person={account.fullName} verified={verified} />;
}
