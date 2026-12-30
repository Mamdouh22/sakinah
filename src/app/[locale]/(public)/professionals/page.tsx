import { connection } from "next/server";
import { Directory } from "@/components/discovery/Directory";
import { db } from "@/lib/db/client";
import { readDirectory } from "@/lib/discovery/repo";

export default async function Page() {
  await connection();
  return <Directory professionals={await readDirectory(db())} />;
}
