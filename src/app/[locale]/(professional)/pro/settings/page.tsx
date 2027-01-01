import { SettingsEditor } from "@/components/professional/SettingsEditor";
import { readOwnSettings } from "@/lib/professional/actions";
import { requireProfessionalArea } from "@/lib/auth/guards";

export default async function Page() {
  await requireProfessionalArea("/pro/settings");
  return <SettingsEditor initial={await readOwnSettings()} />;
}
