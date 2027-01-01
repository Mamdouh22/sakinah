import { ProfileEditor } from "@/components/professional/ProfileEditor";
import { readOwnProfile } from "@/lib/professional/actions";
import { requireProfessionalArea } from "@/lib/auth/guards";

export default async function Page() {
  const account = await requireProfessionalArea("/pro/profile");
  return <ProfileEditor initial={await readOwnProfile()} professionalId={account.id} />;
}
