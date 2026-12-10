import "server-only";
import { headers } from "next/headers";

/**
 * The caller's address for the origin limits, from the host's trusted forwarding headers. Behind Vercel the first
 * `x-forwarded-for` entry is the visitor. Without any header (local development) the value is "unknown", so all local
 * callers share one origin, which is fine for one developer.
 */
export async function requestOrigin(): Promise<string> {
  const h = await headers();
  const real = h.get("x-real-ip");
  if (real) return real.trim();
  const forwarded = h.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return "unknown";
}
