/** The gallery exists only in development and preview builds (FR-023a). */
export function isGalleryEnabled(): boolean {
  return process.env.NODE_ENV === "development" || process.env.VERCEL_ENV === "preview";
}

/** The site is noindex until the owner deliberately sets SITE_LAUNCHED=true. */
export function isSiteLaunched(): boolean {
  return process.env.SITE_LAUNCHED === "true";
}
