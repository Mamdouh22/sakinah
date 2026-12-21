/**
 * The only way server code writes a log line (FR-038, research R-15). It takes an event name and a few safe fields.
 * Keys that could hold a secret are dropped, and anything shaped like an emailed link is replaced, so a password,
 * a token or a token URL cannot reach the output through this function.
 */
const SECRET_KEY = /pass(word|wd)?|token|secret|authorization|cookie|api[-_]?key|hmac|credential|session[-_]?id|jwt|document[-_]?id|storage[-_]?path|signed[-_]?url|licen[cs]e|identity|file[-_]?name|^address$/i;
const LINK_WITH_TOKEN = /\S*\/(?:confirm-email|reset-password)\?\S*token=\S*/gi;
const BARE_TOKEN_PARAM = /([?&]token=)[^\s&"']+/gi;
/** A stored document's path (`applications/<id>/<id>`), its page route, and any address of the storage service, signed or not (FR-012). */
const DOCUMENT_PATH = /applications\/[0-9a-f-]{36}\/[0-9a-f-]{36}/gi;
const DOCUMENT_ROUTE = /\/api\/documents\/[0-9a-f-]{36}/gi;
const STORAGE_ADDRESS = /\S*\/storage\/v1\/\S*/gi;

const REDACTED = "[REDACTED]";

export function redactText(text: string): string {
  return text
    .replace(LINK_WITH_TOKEN, REDACTED)
    .replace(STORAGE_ADDRESS, REDACTED)
    .replace(DOCUMENT_PATH, REDACTED)
    .replace(DOCUMENT_ROUTE, REDACTED)
    .replace(BARE_TOKEN_PARAM, `$1${REDACTED}`);
}

function safeValue(value: unknown, depth: number): unknown {
  if (typeof value === "string") return redactText(value);
  if (typeof value === "number" || typeof value === "boolean" || value === null || value === undefined) return value;
  if (value instanceof Date) return value.toISOString();
  if (depth >= 2) return REDACTED;
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => safeValue(v, depth + 1));
  if (typeof value === "object") return safeFields(value as Record<string, unknown>, depth + 1);
  return REDACTED;
}

/** Copy of `fields` without secret-looking keys, with every string cleaned. */
export function safeFields(fields: Record<string, unknown>, depth = 0): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (SECRET_KEY.test(key)) continue;
    out[key] = safeValue(value, depth);
  }
  return out;
}

export function log(event: string, fields: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ event: redactText(event), ...safeFields(fields) }));
}

/** An error is logged by its name and code only. Its message can hold typed values, so it is never written. */
export function logError(event: string, error: unknown, fields: Record<string, unknown> = {}): void {
  const name = error instanceof Error ? error.name : "UnknownError";
  const code = typeof (error as { code?: unknown } | null)?.code === "string" ? (error as { code: string }).code : undefined;
  console.error(JSON.stringify({ event: redactText(event), error: name, ...(code ? { code } : {}), ...safeFields(fields) }));
}
