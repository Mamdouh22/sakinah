import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const launched = process.env.SITE_LAUNCHED === "true";

// Pages of the accounts slice are never cached, and the pages that carry a link token also never send the address on
// (contracts/routes-and-guards.md, 'Security headers and caching'; research R-05). Arabic has no prefix, English is /en.
const AUTH_PATHS = ["/sign-in", "/sign-up", "/sign-up/check-email", "/confirm-email", "/forgot-password", "/reset-password"];
// The role areas (and the apply and upload paths of slice 003) are never cached either, so the back button cannot reopen a page after sign-out.
const AREA_PATHS = ["/client/:path*", "/pro/:path*", "/admin/:path*", "/application", "/application/:path*", "/apply", "/api/uploads"];
const TOKEN_PATHS = ["/confirm-email", "/reset-password"];
const withLocales = (paths: string[]) => paths.flatMap((path) => [path, `/en${path}`]);

const nextConfig: NextConfig = {
  ...(process.env.SAKINAH_TEST_MODE === "1" && /^[a-f0-9]{16}$/.test(process.env.SAKINAH_TEST_RUN_ID ?? "")
    ? { typescript: { tsconfigPath: `.test-runs/${process.env.SAKINAH_TEST_RUN_ID}/tsconfig.json` } } : {}),
  distDir: process.env.NEXT_DIST_DIR || ".next",
  experimental: {
    // Turbopack's child process runtime needs loopback TCP, which may be blocked in sandboxed environments.
    turbopackPluginRuntimeStrategy: "forceWorkerThreads",
  },
  // The development indicator floats over the bottom corner and covers the bottom bar while testing.
  devIndicators: false,
  async headers() {
    const noindex = { key: "X-Robots-Tag", value: "noindex, nofollow" };
    return [
      ...withLocales([...AUTH_PATHS, ...AREA_PATHS]).map((source) => ({ source, headers: [{ key: "Cache-Control", value: "no-store" }] })),
      ...withLocales(TOKEN_PATHS).map((source) => ({ source, headers: [{ key: "Referrer-Policy", value: "no-referrer" }] })),
      // The gallery is never indexed, even after launch.
      { source: "/gallery", headers: [noindex] },
      { source: "/en/gallery", headers: [noindex] },
      // Everything is noindex until the owner sets SITE_LAUNCHED=true.
      ...(launched ? [] : [{ source: "/:path*", headers: [noindex] }]),
    ];
  },
};

export default withNextIntl(nextConfig);
