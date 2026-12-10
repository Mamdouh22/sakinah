import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const launched = process.env.SITE_LAUNCHED === "true";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // The development indicator floats over the bottom corner and covers the bottom bar while testing.
  devIndicators: false,
  async headers() {
    const noindex = { key: "X-Robots-Tag", value: "noindex, nofollow" };
    return [
      // The gallery is never indexed, even after launch.
      { source: "/gallery", headers: [noindex] },
      { source: "/en/gallery", headers: [noindex] },
      // Everything is noindex until the owner sets SITE_LAUNCHED=true.
      ...(launched ? [] : [{ source: "/:path*", headers: [noindex] }]),
    ];
  },
};

export default withNextIntl(nextConfig);
