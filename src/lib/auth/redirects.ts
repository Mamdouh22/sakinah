import { AREA_SEGMENT, landingPathFor } from "./landing";
import type { Role } from "./roles";

// Control characters, space, and the line and paragraph separators. Built from code numbers so the file holds no invisible characters.
const CONTROL_OR_SPACE = new RegExp(`[${String.fromCharCode(0)}-${String.fromCharCode(32)}${String.fromCharCode(127)}-${String.fromCharCode(159)}${String.fromCharCode(0x2028)}${String.fromCharCode(0x2029)}]`);

/** Decodes percent escapes up to three times so a doubly encoded trick cannot hide. Null when the text is malformed. */
function fullyDecode(value: string): string | null {
  let current = value;
  for (let i = 0; i < 3; i++) {
    let next: string;
    try {
      next = decodeURIComponent(current);
    } catch {
      return null;
    }
    if (next === current) return current;
    current = next;
  }
  return current;
}

/**
 * Where to send a person after sign-in (contracts/routes-and-guards.md). `next` is honoured only when it is a path
 * inside the signed-in role's own area, optionally with the English prefix `/en`. It must not contain `//`, a
 * scheme, a backslash, a control character or a dot segment, also after decoding. Anything else gives the role's
 * landing path. The result is always safe to redirect to.
 */
export function safeNextPath(next: string | null | undefined, role: Role): string {
  const landing = landingPathFor(role);
  if (typeof next !== "string" || next === "" || next.length > 2048) return landing;
  if (!next.startsWith("/")) return landing;

  const decoded = fullyDecode(next);
  if (decoded === null) return landing;

  for (const text of [next, decoded]) {
    if (text.includes("\\") || text.includes("//") || CONTROL_OR_SPACE.test(text)) return landing;
    if (text.startsWith("//")) return landing;
  }

  // Judge the path only, not the query or fragment.
  const path = decoded.split(/[?#]/, 1)[0];
  if (path.includes(":")) {
    // A colon in the first segment is how a scheme hides ("/javascript:..."); a colon deeper is harmless text.
    const first = path.split("/")[1] ?? "";
    if (first.includes(":")) return landing;
  }
  const segments = path.split("/").slice(1);
  if (segments.some((s) => s === "." || s === "..")) return landing;

  const withoutLocale = segments[0] === "en" ? segments.slice(1) : segments;
  // Exact bridge grammar only. The bridge independently checks its private HTTP-only capability.
  if (role === "client" && /^(?:\/en)?\/reserve\/continue\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(next)) return next;
  const area = AREA_SEGMENT[role];
  if (withoutLocale[0] !== area) return landing;

  return next;
}
