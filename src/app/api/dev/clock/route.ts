import { getTestOffset, isProductionBuild, now, setTestInstant, setTestOffset } from "@/lib/auth/clock";
import { bookingInstant } from "@/lib/booking/access";

const NOT_FOUND = () => new Response("Not found", { status: 404 });

/**
 * Test clock (research R-16). Body: { "offsetMinutes": number } sets the offset, { "advanceMinutes": number } adds to it,
 * { "reset": true } clears it. Exists only when NODE_ENV is not "production": in a production build this is a 404.
 */
export async function POST(request: Request): Promise<Response> {
  if (isProductionBuild()) return NOT_FOUND();
  let body: { offsetMinutes?: unknown; advanceMinutes?: unknown; reset?: unknown; instant?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }
  if (body.instant !== undefined) {
    // Exact freeze is restricted to an isolated, preflighted test app, in addition to the production refusal above.
    const runId = process.env.SAKINAH_TEST_RUN_ID;
    if (process.env.SAKINAH_TEST_MODE !== "1" || process.env.SAKINAH_TEST_PREFLIGHT_PASSED !== "1" || !/^[a-f0-9]{16}$/.test(runId ?? "") ||
      process.env.SAKINAH_TEST_APP_SCHEMA !== `sakinah_app_${runId}` || process.env.SAKINAH_TEST_AUTH_SCHEMA !== `sakinah_auth_${runId}`) return NOT_FOUND();
    const instant = bookingInstant(body.instant);
    if (!instant || !setTestInstant(new Date(instant))) return Response.json({ ok: false }, { status: 400 });
  } else if (body.reset === true) setTestOffset(0);
  else if (typeof body.offsetMinutes === "number") setTestOffset(body.offsetMinutes * 60_000);
  else if (typeof body.advanceMinutes === "number") setTestOffset(getTestOffset() + body.advanceMinutes * 60_000);
  else return Response.json({ ok: false }, { status: 400 });
  return Response.json({ ok: true, offsetMinutes: getTestOffset() / 60_000, now: now().toISOString() });
}

export async function GET(): Promise<Response> {
  return NOT_FOUND();
}
