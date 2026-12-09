import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { GalleryContent } from "@/components/gallery/GalleryContent";
import { routing } from "@/i18n/routing";
import { isGalleryEnabled } from "@/lib/gallery-gate";

// The gallery is never indexed and exists only in development and preview builds (FR-001, FR-023a).
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function GalleryPage({ params }: { params: Promise<{ locale: string }> }) {
  if (!isGalleryEnabled()) notFound();
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  return <GalleryContent locale={locale} />;
}
