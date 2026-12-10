import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { readDevMail } from "@/lib/email/transports/dev-file";
import { isGalleryEnabled } from "@/lib/gallery-gate";

export const dynamic = "force-dynamic";

/** Development mailbox: every message the dev-file transport wrote, newest first. Not found in a production build. */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  if (!isGalleryEnabled()) notFound();
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("dev.mailbox");
  const messages = await readDevMail();
  return (
    <main id="main" className="mx-auto flex max-w-prose flex-col gap-4 p-4 md:p-6">
      <h1 className="m-0 text-page text-ink">{t("title")}</h1>
      <p className="m-0 text-body text-ink-2">{t("intro")}</p>
      {messages.length === 0 ? <p className="m-0 text-body text-ink-2">{t("empty")}</p> : null}
      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        {messages.map((m) => (
          <li key={`${m.createdAt}-${m.to}-${m.subject}`} className="rounded-card border border-line bg-white p-4">
            <p className="m-0 text-ui font-semibold text-ink">{m.subject}</p>
            <p className="m-0 text-caption text-ink-3">
              {t("to")}: <span dir="ltr">{m.to}</span> · {t("sent")}: <span dir="ltr">{m.createdAt}</span>
            </p>
            <pre dir="ltr" className="m-0 mt-2 whitespace-pre-wrap break-words text-caption text-ink-2">
              {m.text}
            </pre>
          </li>
        ))}
      </ul>
    </main>
  );
}
