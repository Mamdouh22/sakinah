import { getTestOffset, isProductionBuild, setTestOffset } from "@/lib/auth/clock";

const NOT_FOUND = () => new Response("Not found", { status: 404 });

/**
 * Test clock (research R-16). Body: { "offsetMinutes": number } sets the offset, { "advanceMinutes": number } adds to it,
 * { "reset": true } clears it. Exists only when NODE_ENV is not "production": in a production build this is a 404.
 */
export async function POST(request: Request): Promise<Response> {
  if (isProductionBuild()) return NOT_FOUND();
  let body: { offsetMinutes?: unknown; advanceMinutes?: unknown; reset?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }
  if (body.reset === true) setTestOffset(0);
  else if (typeof body.offsetMinutes === "number") setTestOffset(body.offsetMinutes * 60_000);
  else if (typeof body.advanceMinutes === "number") setTestOffset(getTestOffset() + body.advanceMinutes * 60_000);
  else return Response.json({ ok: false }, { status: 400 });
  return Response.json({ ok: true, offsetMinutes: getTestOffset() / 60_000 });
}

export async function GET(): Promise<Response> {
  return NOT_FOUND();
}
