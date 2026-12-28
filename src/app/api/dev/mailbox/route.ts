import { NextResponse, type NextRequest } from "next/server";
import { latestDevMailFor } from "@/lib/email/transports/dev-file";
import { isGalleryEnabled } from "@/lib/gallery-gate";

export const dynamic = "force-dynamic";

/**
 * Development mailbox (contracts/email-messages.md): the latest message for `?to=`. Only where the gallery exists
 * (development and preview). In a production build, and when there is no message for the address, it is not found.
 */
export async function GET(request: NextRequest) {
  if (!isGalleryEnabled()) return new NextResponse(null, { status: 404 });
  const to = request.nextUrl.searchParams.get("to") ?? "";
  const message = to ? await latestDevMailFor(to, process.env.SAKINAH_TEST_MODE === "1" ? process.env.SAKINAH_TEST_MAILBOX_DIRECTORY : undefined) : null;
  if (!message) return new NextResponse(null, { status: 404 });
  return NextResponse.json(message, { headers: { "Cache-Control": "no-store" } });
}
