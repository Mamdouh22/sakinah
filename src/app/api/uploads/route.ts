import { NextResponse, type NextRequest } from "next/server";
import { uploadDeps } from "@/lib/onboarding/deps";
import { uploadCore, type UploadResult } from "@/lib/onboarding/uploads";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

const json = (body: UploadResult, status: number) => NextResponse.json(body, { status, headers: NO_STORE });

function statusFor(result: UploadResult): number {
  if (result.ok) return 200;
  if (result.code === "auth.paused") return 429;
  if (result.code === "apply.uploadNotAllowed") return 403;
  if (result.code === "auth.genericError") return 500;
  return 400;
}

/**
 * One file per request, at most 4 MB (contracts/documents-and-storage.md "Upload"), so the request stays under the
 * host's 4.5 MB body limit. A route handler, not a server action (an action's body limit is 1 MB). The answer is JSON with
 * ids only. The file's name and the type the browser claims are never read; the bytes decide (`uploadCore`).
 */
export async function POST(request: NextRequest) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ ok: false, code: "apply.uploadInvalid" }, 400);
  }
  const file = form.get("file");
  if (!(file instanceof File)) return json({ ok: false, code: "apply.uploadInvalid" }, 400);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const result = await uploadCore(await uploadDeps(), { bytes, kind: form.get("kind"), applicationId: form.get("applicationId") });
  return json(result, statusFor(result));
}
