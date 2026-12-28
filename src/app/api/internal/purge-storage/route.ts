import { NextResponse, type NextRequest } from "next/server";
import { adminClient } from "@/lib/auth/supabase";
import { now } from "@/lib/auth/clock";
import { db } from "@/lib/db/client";
import { getEnv } from "@/lib/env";
import { logError } from "@/lib/log";
import { purgeStorageCore } from "@/lib/onboarding/purge-storage";
import { createSupabaseDocumentStorage } from "@/lib/onboarding/storage";

export const dynamic = "force-dynamic";

const HEADERS = { "Cache-Control": "no-store" } as const;
const notFound = () => new NextResponse(null, { status: 404, headers: HEADERS });

/**
 * The hourly storage job (contracts/documents-and-storage.md "Removing files"). Called by `pg_cron` through `pg_net`
 * with `Authorization: Bearer <INTERNAL_JOB_SECRET>`. Anything else, including a missing secret setting, is a plain
 * 404. It is not linked from any page. The answer is counts only.
 */
export async function POST(request: NextRequest) {
  if (process.env.SAKINAH_TEST_MODE === "1") return notFound();
  try {
    const result = await purgeStorageCore(
      { db: db(), storage: createSupabaseDocumentStorage(adminClient()), now, secret: getEnv().INTERNAL_JOB_SECRET },
      request.headers.get("authorization"),
    );
    if (result.status !== 200) return notFound();
    return NextResponse.json(result.counts, { status: 200, headers: HEADERS });
  } catch (error) {
    // Only the error's name and code are logged (src/lib/log.ts). The caller learns nothing.
    logError("purge_storage_failed", error);
    return new NextResponse(null, { status: 500, headers: HEADERS });
  }
}

/** Any other method looks like a page that is not there. */
export const GET = notFound;
