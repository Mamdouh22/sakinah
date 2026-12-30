import { Directory } from "@/components/discovery/Directory";
import { readDirectory } from "@/lib/discovery/repo";
import { db } from "@/lib/db/client";
import { requireRole } from "@/lib/auth/guards";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  await params;
  await requireRole(["client"], "/client/new-booking");
  return <Directory professionals={await readDirectory(db())} />;
}
