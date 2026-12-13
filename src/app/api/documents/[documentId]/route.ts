import { NextResponse, type NextRequest } from "next/server";
import { documentDeps } from "@/lib/onboarding/deps";
import { serveDocument } from "@/lib/onboarding/serve-document";

export const dynamic = "force-dynamic";

/**
 * Opens one stored document through a 60-second address (contracts/documents-and-storage.md "Serving a file"). This
 * route does its own authorisation: it is not behind a layout. The address is only ever in the redirect, never in a page,
 * and nothing here logs the id, the path or the address.
 */
export async function GET(_request: NextRequest, context: { params: Promise<{ documentId: string }> }) {
  const { documentId } = await context.params;
  const result = await serveDocument(await documentDeps(), documentId);
  if (result.status === 302) return new NextResponse(null, { status: 302, headers: { ...result.headers, Location: result.location } });
  return new NextResponse(null, { status: 404, headers: result.headers });
}
