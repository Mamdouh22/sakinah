import type { MetadataRoute } from "next";
import { isSiteLaunched } from "@/lib/gallery-gate";

// Everything is disallowed until the owner sets SITE_LAUNCHED=true on a production build (FR-023a).
// The admin area stays disallowed after launch too (G38).
export default function robots(): MetadataRoute.Robots {
  const open = process.env.NODE_ENV === "production" && isSiteLaunched();
  return { rules: open ? { userAgent: "*", allow: "/", disallow: ["/admin", "/en/admin"] } : { userAgent: "*", disallow: "/" } };
}
