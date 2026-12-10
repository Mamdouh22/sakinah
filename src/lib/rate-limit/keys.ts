import { createHmac } from "node:crypto";
import { isIPv4, isIPv6 } from "node:net";
import { normaliseMobile } from "@/lib/validation";

/**
 * Keys for `rate_limits.key_hash` (contracts/rate-limits-and-sessions.md, "Keys"). HMAC-SHA256 with a server secret,
 * so the table holds no readable email, mobile number or address. The key is computed from the typed text alone,
 * before any account lookup.
 */
function hmac(secret: string, domain: string, value: string): string {
  return createHmac("sha256", secret).update(`${domain}:${value}`, "utf8").digest("hex");
}

/** What an identifier is reduced to before hashing: a normalised mobile number, or a trimmed lower case email. */
export function normaliseIdentifier(typed: string): string {
  const mobile = normaliseMobile(typed);
  return mobile ?? typed.trim().toLowerCase();
}

export function identifierKey(secret: string, typed: string): string {
  return hmac(secret, "id", normaliseIdentifier(typed));
}

/** An IPv6 address is reduced to its /64 prefix (first four groups). IPv4 and IPv4-mapped IPv6 give the IPv4 address. */
export function originPrefix(address: string): string {
  const raw = address.trim().replace(/^\[|\]$/g, "").split("%")[0].toLowerCase();
  if (isIPv4(raw)) return raw;
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(raw);
  if (mapped && isIPv4(mapped[1])) return mapped[1];
  if (!isIPv6(raw)) return "unknown";

  let head = raw;
  let tail = "";
  if (raw.includes("::")) [head, tail] = raw.split("::");
  const headGroups = head ? head.split(":") : [];
  const tailGroups = tail ? tail.split(":") : [];
  const missing = 8 - headGroups.length - tailGroups.length;
  const groups = raw.includes("::") ? [...headGroups, ...Array(Math.max(missing, 0)).fill("0"), ...tailGroups] : headGroups;
  return groups.slice(0, 4).map((g) => g.padStart(4, "0")).join(":") + "::/64";
}

export function originKey(secret: string, address: string): string {
  return hmac(secret, "origin", originPrefix(address));
}
